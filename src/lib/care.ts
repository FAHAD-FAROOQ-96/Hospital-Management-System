import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import prisma from '@/lib/dbConnect';
import { canonicalPatientId } from '@/modules/patient/canonical-patient';
import { OutpatientError } from '@/lib/outpatient-errors';
import { openTheatreStatuses } from '@/lib/theatre';
import { openBloodStatuses } from '@/lib/blood-bank';

export const careRoles = ['ADMIN', 'SUPER_ADMIN', 'RECEPTIONIST', 'NURSE', 'DOCTOR'] as const;
export const careManagers = ['ADMIN', 'SUPER_ADMIN'] as const;
export const activeCare = ['WAITING', 'TRIAGED', 'IN_TREATMENT', 'ADMITTED'];
export type CareActor = { id: string; name: string; role?: string | null };
const id = z.number().int().positive();
const note = z.string().trim().min(1).max(5000);
const wardKind = z.enum(['EMERGENCY', 'INPATIENT', 'ICU']);
export const intakeSchema = z.object({ patientId: id, doctorId: id.optional(), source: z.enum(['EMERGENCY', 'DIRECT']), reason: note });
export const bedChangeSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('ward'), name: z.string().trim().min(1).max(100), kind: wardKind }),
  z.object({ action: z.literal('bed'), wardId: id, label: z.string().trim().min(1).max(40) }),
  z.object({ action: z.literal('availability'), bedId: id, enabled: z.boolean() }),
]);

const observations = z.object({
  temperature: z.number().min(0).max(100).optional(), pulse: z.number().int().min(0).max(1000).optional(),
  respiration: z.number().int().min(0).max(1000).optional(), spo2: z.number().min(0).max(100).optional(),
  systolic: z.number().int().min(0).max(1000).optional(), diastolic: z.number().int().min(0).max(1000).optional(),
}).refine(v => (v.systolic === undefined) === (v.diastolic === undefined), 'Enter both blood pressure values.');

export const careChangeSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('assign'), doctorId: id }),
  z.object({ action: z.literal('triage'), priority: z.number().int().min(1).max(5), note, observations: observations.optional() }),
  z.object({ action: z.literal('treat'), bedId: id.optional(), note }),
  z.object({ action: z.literal('admit'), bedId: id, note }),
  z.object({ action: z.literal('transfer'), bedId: id, note }),
  z.object({ action: z.enum(['icu-admit', 'icu-transfer', 'icu-stepdown']), bedId: id, note, handoff: note }),
  z.object({ action: z.literal('observe'), note, observations }),
  z.object({ action: z.literal('handover'), note }),
  z.object({ action: z.literal('discharge'), disposition: z.enum(['DISCHARGED', 'REFERRED']), note, instructions: note }),
  z.object({ action: z.literal('left'), note }),
]);

export function doctorScope(actor: CareActor): Prisma.CareStayWhereInput {
  return actor.role === 'DOCTOR' ? { doctor: { userId: actor.id } } : {};
}

export const careOverview = {
  patient: { select: { id: true, firstName: true, lastName: true } },
  doctor: { select: { id: true, name: true } },
  occupancy: { include: { bed: { include: { ward: true } } } },
} satisfies Prisma.CareStayInclude;

export function canSeeClinical(actor: CareActor) {
  return actor.role !== 'RECEPTIONIST';
}

const access: Record<z.infer<typeof careChangeSchema>['action'], readonly string[]> = {
  assign: [...careManagers, 'RECEPTIONIST', 'NURSE'], triage: ['DOCTOR', 'NURSE'],
  treat: ['DOCTOR'], admit: ['DOCTOR'], transfer: [...careManagers, 'DOCTOR', 'NURSE'],
  'icu-admit': ['DOCTOR'], 'icu-transfer': ['DOCTOR', 'NURSE'], 'icu-stepdown': ['DOCTOR'],
  observe: ['DOCTOR', 'NURSE'], handover: ['NURSE', 'DOCTOR'], discharge: ['DOCTOR'],
  left: [...careManagers, 'RECEPTIONIST', 'NURSE', 'DOCTOR'],
};

function record(tx: Prisma.TransactionClient, stayId: number, actor: CareActor, kind: string, note?: string, data?: object) {
  return tx.careEvent.create({ data: { stayId, kind, actorId: actor.id, actorName: actor.name, note, data: data ? JSON.stringify(data) : undefined } });
}

async function verifyDoctor(tx: Prisma.TransactionClient, doctorId?: number) {
  if (!doctorId) return;
  if (!await tx.doctor.findFirst({ where: { id: doctorId, user: { role: 'DOCTOR', status: 'ACTIVE', OR: [{ banned: false }, { banned: null }] } }, select: { id: true } })) {
    throw new OutpatientError('Choose a doctor with an active staff account.', 400);
  }
}

export async function openCareStay(actor: CareActor, input: z.infer<typeof intakeSchema>) {
  return prisma.$transaction(async tx => {
    const patientId = await canonicalPatientId(tx, input.patientId);
    if (!patientId) throw new OutpatientError('Patient not found.', 404);
    if (await tx.careStay.findFirst({ where: { patientId, endedAt: null }, select: { id: true } })) {
      throw new OutpatientError('This patient already has an open care episode.');
    }
    await verifyDoctor(tx, input.doctorId);
    const stay = await tx.careStay.create({ data: { patientId, doctorId: input.doctorId, source: input.source, arrivalReason: input.reason } });
    await record(tx, stay.id, actor, 'ARRIVAL', undefined, { doctorId: input.doctorId });
    return stay;
  });
}

async function placeBed(tx: Prisma.TransactionClient, stayId: number, bedId: number, kind: z.infer<typeof wardKind>) {
  const bed = await tx.careBed.findUnique({ where: { id: bedId }, include: { ward: true, occupancy: true } });
  if (!bed || !bed.enabled || bed.ward.kind !== kind) throw new OutpatientError('Choose an enabled bed in the correct ward type.');
  if (bed.occupancy) throw new OutpatientError('This bed is already occupied.');
  await tx.careOccupancy.deleteMany({ where: { stayId } });
  await tx.careOccupancy.create({ data: { bedId, stayId } });
  return `${bed.ward.name} · ${bed.label}`;
}

export async function changeCareStay(id: number, actor: CareActor, input: z.infer<typeof careChangeSchema>,
  transfer?: { expectedId: string; transaction: Prisma.TransactionClient }) {
  if (!access[input.action].some(role => role === actor.role)) throw new OutpatientError('This action is restricted to the responsible staff.', 403);
  const change = async (tx: Prisma.TransactionClient) => {
    const stay = await tx.careStay.findUnique({ where: { id, AND: [doctorScope(actor)] }, include: careOverview });
    if (!stay) throw new OutpatientError('Care episode not found.', 404);
    if (stay.endedAt) throw new OutpatientError('This care episode is closed.');
    if (['discharge', 'left'].includes(input.action) &&
        await tx.facilityOutbound.findFirst({ where: { stayId: id, completedAt: null, cancelledAt: null, id: transfer ? { not: transfer.expectedId } : undefined }, select: { id: true } })) {
      throw new OutpatientError('Confirm the facility transfer receipt before closing this care episode.');
    }
    if (['discharge', 'left'].includes(input.action) &&
        await tx.bloodRequest.findFirst({ where: { careStayId: id, status: { in: openBloodStatuses } }, select: { id: true } })) {
      throw new OutpatientError('Resolve the open transfusion request before closing the care episode.');
    }
    if (['discharge', 'left'].includes(input.action) &&
        await tx.maternityCase.findFirst({ where: { labourStayId: id, status: 'LABOUR' }, select: { id: true } })) {
      throw new OutpatientError('Record delivery or an external maternity transfer before closing the labour admission.');
    }
    if (['discharge', 'left'].includes(input.action) &&
        await tx.theatreCase.count({ where: { careStayId: id, status: { in: openTheatreStatuses } } })) {
      throw new OutpatientError('Resolve the linked theatre case before closing this care episode.');
    }
    const from = stay.occupancy ? `${stay.occupancy.bed.ward.name} · ${stay.occupancy.bed.label}` : null;
    const inIcu = stay.occupancy?.bed.ward.kind === 'ICU';
    const data: Prisma.CareStayUncheckedUpdateInput = {};
    let details: object | undefined;
    function requireStatus(...allowed: string[]) {
      if (!allowed.includes(stay!.status)) throw new OutpatientError('This action is unavailable at the current stage.');
    }
    switch (input.action) {
      case 'assign':
        if (inIcu && !careManagers.some(role => actor.role === role)) throw new OutpatientError('An administrator must change the ICU attending doctor.', 403);
        await verifyDoctor(tx, input.doctorId);
        data.doctorId = input.doctorId;
        details = { fromDoctorId: stay.doctorId, toDoctorId: input.doctorId };
        break;
      case 'triage':
        if (stay.source !== 'EMERGENCY') throw new OutpatientError('Triage applies to emergency arrivals.');
        requireStatus('WAITING', 'TRIAGED', 'IN_TREATMENT');
        if (stay.status === 'WAITING') data.status = 'TRIAGED';
        details = { priority: input.priority, observations: input.observations };
        break;
      case 'treat':
        requireStatus('TRIAGED');
        data.status = 'IN_TREATMENT';
        if (input.bedId) details = { from, to: await placeBed(tx, id, input.bedId, 'EMERGENCY') };
        break;
      case 'admit':
        requireStatus(stay.source === 'DIRECT' ? 'WAITING' : 'IN_TREATMENT');
        data.status = 'ADMITTED';
        data.admittedAt = new Date();
        details = { from, to: await placeBed(tx, id, input.bedId, 'INPATIENT') };
        break;
      case 'transfer':
        requireStatus('ADMITTED', 'IN_TREATMENT');
        if (inIcu) throw new OutpatientError('Use an ICU transfer or step-down action.');
        details = { from, to: await placeBed(tx, id, input.bedId, stay.status === 'ADMITTED' ? 'INPATIENT' : 'EMERGENCY') };
        break;
      case 'icu-admit': {
        requireStatus(stay.source === 'DIRECT' ? 'WAITING' : 'IN_TREATMENT', 'ADMITTED');
        if (inIcu || await tx.icuEpisode.findFirst({ where: { stayId: id, endedAt: null }, select: { id: true } })) {
          throw new OutpatientError('This patient is already admitted to the ICU.');
        }
        const to = await placeBed(tx, id, input.bedId, 'ICU');
        const now = new Date();
        const episode = await tx.icuEpisode.create({ data: { stayId: id, startedAt: now } });
        data.status = 'ADMITTED';
        if (!stay.admittedAt) data.admittedAt = now;
        details = { from, to, handoff: input.handoff, icuEpisodeId: episode.id };
        break;
      }
      case 'icu-transfer':
      case 'icu-stepdown': {
        requireStatus('ADMITTED');
        if (!inIcu) throw new OutpatientError('This action requires a current ICU bed.');
        const episode = await tx.icuEpisode.findFirst({ where: { stayId: id, endedAt: null }, select: { id: true } });
        if (!episode) throw new OutpatientError('No active ICU episode was found.');
        const stepdown = input.action === 'icu-stepdown';
        const to = await placeBed(tx, id, input.bedId, stepdown ? 'INPATIENT' : 'ICU');
        if (stepdown) await tx.icuEpisode.update({ where: { id: episode.id }, data: { endedAt: new Date(), disposition: 'STEP_DOWN' } });
        details = { from, to, handoff: input.handoff, icuEpisodeId: episode.id };
        break;
      }
      case 'observe':
        requireStatus('TRIAGED', 'IN_TREATMENT', 'ADMITTED');
        details = { observations: input.observations };
        break;
      case 'handover':
        requireStatus('TRIAGED', 'IN_TREATMENT', 'ADMITTED');
        break;
      case 'discharge':
        requireStatus('IN_TREATMENT', 'ADMITTED');
        if (await tx.inpatientDose.findFirst({ where: { stayId: id, status: 'ORDERED' }, select: { id: true } })) {
          throw new OutpatientError('Resolve all outstanding medication doses before discharge.');
        }
        data.status = input.disposition;
        data.endedAt = new Date();
        if (inIcu) await tx.icuEpisode.updateMany({ where: { stayId: id, endedAt: null },
          data: { endedAt: data.endedAt, disposition: input.disposition } });
        details = { from, disposition: input.disposition, instructions: input.instructions };
        break;
      case 'left':
        requireStatus('WAITING', 'TRIAGED', 'IN_TREATMENT');
        data.status = 'LEFT';
        data.endedAt = new Date();
        details = { from };
        break;
    }
    if (data.endedAt) await tx.careOccupancy.deleteMany({ where: { stayId: id } });
    if (Object.keys(data).length) await tx.careStay.update({ where: { id }, data });
    await record(tx, id, actor, input.action.toUpperCase().replaceAll('-', '_'), 'note' in input ? input.note : undefined, details);
    return tx.careStay.findUniqueOrThrow({ where: { id }, include: careOverview });
  };
  return transfer ? change(transfer.transaction) : prisma.$transaction(change);
}

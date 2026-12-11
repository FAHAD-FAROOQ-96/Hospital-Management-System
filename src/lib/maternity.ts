import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import prisma from '@/lib/dbConnect';
import { OutpatientError } from '@/lib/outpatient-errors';
import { hospitalDate } from '@/modules/appointment/calendar';

export const maternityRoles = ['DOCTOR', 'NURSE'] as const;
type Actor = { id: string; name: string; role?: string | null };
const id = z.int().positive();
const note = z.string().trim().min(1).max(6000);
const short = z.string().trim().min(1).max(100);
const request = z.object({ requestKey: z.uuid() });
const entry = request.extend({ id, notes: note });
const birth = z.object({
  outcome: z.enum(['LIVE_BIRTH', 'STILLBIRTH']), sex: z.enum(['MALE', 'FEMALE', 'OTHER']),
  firstName: short.optional(), lastName: short.optional(), birthAt: z.iso.datetime({ offset: true }).optional(),
  weightGrams: z.int().positive().max(15000).optional(), notes: note.optional(),
}).refine(value => value.outcome === 'LIVE_BIRTH' ? Boolean(value.firstName && value.lastName) : !value.firstName && !value.lastName,
  'Enter names for each live-born newborn only.');
export const maternityChange = z.discriminatedUnion('action', [
  request.extend({ action: z.literal('open'), encounter: z.enum(['APPOINTMENT', 'STAY']), encounterId: id,
    nurseId: short, dueOn: z.iso.date().optional(), notes: note }),
  request.extend({ action: z.literal('assign-nurse'), id, nurseId: short }),
  entry.extend({ action: z.literal('antenatal'), appointmentId: id.optional(), weightKg: z.number().positive().max(500).optional(),
    systolic: z.int().min(0).max(1000).optional(), diastolic: z.int().min(0).max(1000).optional() })
    .refine(value => (value.systolic === undefined) === (value.diastolic === undefined) &&
      (value.systolic === undefined || value.diastolic === undefined || value.systolic >= value.diastolic), 'Enter both blood pressure measurements and check their values.'),
  entry.extend({ action: z.literal('labour-start'), stayId: id }),
  entry.extend({ action: z.literal('labour-note') }),
  entry.extend({ action: z.literal('delivery'), method: z.enum(['VAGINAL', 'ASSISTED_VAGINAL', 'CAESAREAN', 'OTHER']), births: z.array(birth).min(1).max(12) }),
  entry.extend({ action: z.literal('maternal-postnatal') }),
  entry.extend({ action: z.literal('newborn-postnatal'), birthId: id, weightGrams: z.int().positive().max(15000).optional() }),
  entry.extend({ action: z.literal('close'), disposition: z.enum(['FOLLOW_UP_COMPLETE', 'TRANSFERRED', 'PREGNANCY_ENDED', 'OTHER']) }),
]);

const nurseScope = { role: 'NURSE', status: 'ACTIVE', OR: [{ banned: null }, { banned: false }] } satisfies Prisma.UserWhereInput;
const identity = { patient: { select: { id: true, firstName: true, lastName: true } }, doctor: { select: { name: true } },
  nurse: { select: { name: true } } } satisfies Prisma.MaternityCaseInclude;

function scope(actor: Actor): Prisma.MaternityCaseWhereInput {
  if (actor.role === 'DOCTOR') return { doctor: { userId: actor.id } };
  if (actor.role === 'NURSE') return { nurseId: actor.id };
  throw new OutpatientError('Maternity access requires the assigned clinical team.', 403);
}

export async function readMaternity(actor: Actor, caseId?: number, appointmentId?: number, stayId?: number, history = false) {
  const rows = await prisma.maternityCase.findMany({
    where: { AND: [scope(actor), { id: caseId, appointmentId,
      ...(stayId ? { OR: [{ intakeStayId: stayId }, { labourStayId: stayId }] } : {}),
      ...(!caseId && !appointmentId && !stayId ? { closedAt: history ? { not: null } : null } : {}),
    }] },
    include: { ...identity, births: { orderBy: { sequence: 'asc' }, include: { newborn: { select: { id: true, firstName: true, lastName: true } } } },
      ...(caseId ? { entries: { orderBy: { id: 'asc' as const } } } : {}) },
    orderBy: { id: 'desc' }, take: caseId ? 1 : 100,
  });
  if (caseId && !rows.length) throw new OutpatientError('Maternity case not found.', 404);
  return { cases: rows, nurses: actor.role === 'DOCTOR' ? await prisma.user.findMany({ where: nurseScope,
    select: { id: true, name: true }, orderBy: { name: 'asc' } }) : [] };
}

async function verifyNurse(tx: Prisma.TransactionClient, id: string) {
  if (!await tx.user.findFirst({ where: { id, ...nurseScope }, select: { id: true } })) throw new OutpatientError('Choose an active nurse.', 400);
}

export async function writeMaternity(actor: Actor, input: z.infer<typeof maternityChange>) {
  const clinicalScope = scope(actor);
  if (['open', 'assign-nurse', 'labour-start', 'delivery', 'close'].includes(input.action) && actor.role !== 'DOCTOR') {
    throw new OutpatientError('This action requires the assigned doctor.', 403);
  }
  const { action, requestKey, ...fields } = input;
  const details = JSON.stringify(fields);
  const kind = action.toUpperCase().replaceAll('-', '_');
  return prisma.$transaction(async tx => {
    const log = (caseId: number, birthId?: number) => tx.maternityEntry.create({ data: {
      caseId, birthId, kind, requestKey, actorId: actor.id, actorName: actor.name, details,
    } });
    const previous = await tx.maternityEntry.findUnique({ where: { requestKey },
      select: { caseId: true, actorId: true, kind: true, details: true } });
    if (previous) {
      if (previous.actorId !== actor.id || previous.kind !== kind || previous.details !== details) throw new OutpatientError('This request key is already in use.');
      if (!await tx.maternityCase.findFirst({ where: { id: previous.caseId, ...clinicalScope }, select: { id: true } })) throw new OutpatientError('Maternity case not found.', 404);
      return { id: previous.caseId };
    }
    if (input.action === 'open') {
      const shared = { id: input.encounterId, doctor: { userId: actor.id } };
      const encounter = input.encounter === 'APPOINTMENT' ?
        await tx.appointment.findFirst({ where: { ...shared, status: { in: ['CHECKED_IN', 'COMPLETED'] } }, select: { patientId: true, doctorId: true } }) :
        await tx.careStay.findFirst({ where: { ...shared, status: 'ADMITTED', endedAt: null }, select: { patientId: true, doctorId: true } });
      if (!encounter?.patientId || !encounter.doctorId) throw new OutpatientError('Choose an assigned, checked-in appointment or active admission.', 404);
      await verifyNurse(tx, input.nurseId);
      if (await tx.maternityCase.findFirst({ where: { patientId: encounter.patientId, closedAt: null }, select: { id: true } })) {
        throw new OutpatientError('The patient already has an open maternity case.');
      }
      const opened = await tx.maternityCase.create({ data: { patientId: encounter.patientId, doctorId: encounter.doctorId,
        nurseId: input.nurseId, dueOn: input.dueOn,
        ...(input.encounter === 'APPOINTMENT' ? { appointmentId: input.encounterId } : { intakeStayId: input.encounterId }),
      }, select: { id: true } });
      await log(opened.id);
      return opened;
    }

    const current = await tx.maternityCase.findFirst({ where: { id: input.id, ...clinicalScope },
      select: { id: true, patientId: true, doctorId: true, status: true, closedAt: true, labourAt: true,
        labourStay: { select: { status: true, endedAt: true } } } });
    if (!current) throw new OutpatientError('Maternity case not found.', 404);
    if (current.closedAt) throw new OutpatientError('This maternity case is closed.');
    const { id: caseId, status } = current;
    const update: Prisma.MaternityCaseUncheckedUpdateInput = {};
    function requireStatus(...allowed: string[]) {
      if (!allowed.includes(status)) throw new OutpatientError('This action is unavailable at the current maternity stage.');
    }
    let newbornBirth: number | undefined;
    switch (input.action) {
      case 'assign-nurse':
        await verifyNurse(tx, input.nurseId);
        update.nurseId = input.nurseId;
        break;
      case 'antenatal':
        requireStatus('ANTENATAL');
        if (input.appointmentId && !await tx.appointment.findFirst({ where: { id: input.appointmentId, patientId: current.patientId,
          doctorId: current.doctorId, status: { in: ['CHECKED_IN', 'COMPLETED'] } }, select: { id: true } })) {
          throw new OutpatientError('The antenatal appointment must belong to this patient and doctor.', 404);
        }
        break;
      case 'labour-start': {
        requireStatus('ANTENATAL');
        const stay = await tx.careStay.findFirst({ where: { id: input.stayId, patientId: current.patientId,
          doctorId: current.doctorId, status: 'ADMITTED', endedAt: null }, select: { id: true } });
        if (!stay) throw new OutpatientError('Choose this patient’s active admission under the maternity doctor.', 404);
        update.labourStayId = stay.id; update.status = 'LABOUR'; update.labourAt = new Date();
        break;
      }
      case 'labour-note':
        requireStatus('LABOUR');
        if (current.labourStay?.endedAt || current.labourStay?.status !== 'ADMITTED') throw new OutpatientError('The linked labour admission is closed.');
        break;
      case 'delivery': {
        requireStatus('LABOUR');
        if (current.labourStay?.endedAt || current.labourStay?.status !== 'ADMITTED' || !current.labourAt) throw new OutpatientError('The linked labour admission is closed.');
        const now = new Date();
        let last = current.labourAt;
        for (const [index, baby] of input.births.entries()) {
          const birthAt = baby.birthAt ? new Date(baby.birthAt) : now;
          if (birthAt < last || birthAt > now) throw new OutpatientError('Enter birth times in delivery order within the labour admission.', 400);
          last = birthAt;
          const newborn = baby.outcome === 'LIVE_BIRTH' ? await tx.patient.create({ data: { firstName: baby.firstName,
            lastName: baby.lastName, gender: baby.sex, dateOfBirth: new Date(hospitalDate(birthAt) + 'T00:00:00.000Z') }, select: { id: true } }) : null;
          await tx.maternityBirth.create({ data: { caseId, sequence: index + 1, birthAt, outcome: baby.outcome, sex: baby.sex,
            firstName: baby.firstName, lastName: baby.lastName, weightGrams: baby.weightGrams, note: baby.notes, newbornId: newborn?.id } });
        }
        update.deliveredAt = last; update.status = 'POSTNATAL';
        break;
      }
      case 'maternal-postnatal':
        requireStatus('POSTNATAL');
        break;
      case 'newborn-postnatal':
        requireStatus('POSTNATAL');
        if (!await tx.maternityBirth.findFirst({ where: { id: input.birthId, caseId, newbornId: { not: null } }, select: { id: true } })) {
          throw new OutpatientError('Choose a registered newborn from this delivery.', 404);
        }
        newbornBirth = input.birthId;
        break;
      case 'close':
        requireStatus('ANTENATAL', 'LABOUR', 'POSTNATAL');
        if ((status === 'ANTENATAL' && input.disposition === 'FOLLOW_UP_COMPLETE') ||
            (status === 'LABOUR' && input.disposition !== 'TRANSFERRED') ||
            (status === 'POSTNATAL' && input.disposition === 'PREGNANCY_ENDED')) throw new OutpatientError('Choose a disposition for the current maternity stage.', 400);
        update.closedAt = new Date(); update.status = 'CLOSED';
        break;
    }
    if (Object.keys(update).length) await tx.maternityCase.update({ where: { id: caseId }, data: update });
    await log(caseId, newbornBirth);
    return { id: caseId };
  });
}

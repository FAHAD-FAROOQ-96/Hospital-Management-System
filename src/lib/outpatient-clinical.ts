import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import prisma from '@/lib/dbConnect';
import { assignedAppointments } from '@/lib/record-access';
import { OutpatientError } from '@/lib/outpatient-errors';
import { vitalFields } from '@/lib/outpatient-vital-fields';

export const clinicalRoles = ['DOCTOR', 'NURSE'] as const;
const writableStatuses = ['CHECKED_IN', 'COMPLETED'];
type Actor = { id: string; name: string; role?: string | null };
const id = z.int().positive();
const reason = z.string().trim().min(1).max(1000);
const noteText = z.string().trim().max(8000);
const noteSections = z.object({ subjective: noteText, objective: noteText, assessment: noteText, plan: noteText });

const vitalKeys = vitalFields.map(({ key }) => key);
const readings = z.object(Object.fromEntries(vitalFields.map(({ key, min, max, step }) =>
  [key, (step === 1 ? z.int() : z.number()).min(min).max(max).optional()],
)) as Record<typeof vitalKeys[number], z.ZodOptional<z.ZodNumber>>).strict()
  .refine(values => vitalKeys.some(key => values[key] !== undefined), 'Enter at least one measurement.')
  .refine(values => (values.systolic === undefined) === (values.diastolic === undefined), 'Enter both blood pressure measurements.')
  .refine(values => values.systolic === undefined || values.diastolic === undefined || values.systolic >= values.diastolic,
    'Systolic blood pressure must be at least the diastolic value.');

export const clinicalChange = z.discriminatedUnion('action', [
  z.object({ action: z.literal('vitals'), readings, requestKey: z.uuid(), replacesId: id.optional(), reason: reason.optional() })
    .refine(input => Boolean(input.replacesId) === Boolean(input.reason), 'A correction requires the original measurement and a reason.'),
  z.object({ action: z.literal('allergy'), substance: z.string().trim().min(1).max(160),
    category: z.enum(['MEDICATION', 'FOOD', 'ENVIRONMENTAL', 'OTHER']), severity: z.enum(['UNKNOWN', 'MILD', 'MODERATE', 'SEVERE']),
    reaction: z.string().trim().max(1000).optional() }),
  z.object({ action: z.literal('resolve-allergy'), allergyId: id, reason }),
  z.object({ action: z.literal('draft'), version: z.int().nonnegative(), sections: noteSections
    .refine(sections => Object.values(sections).some(Boolean), 'Enter at least one note section.') }),
  z.object({ action: z.literal('sign'), version: id }),
  z.object({ action: z.literal('amend'), reason, content: z.string().trim().min(1).max(8000), requestKey: z.uuid() }),
]);

const visitFields = { id: true, patientId: true, firstName: true, lastName: true, status: true } satisfies Prisma.AppointmentSelect;
const vitalFieldsForRead = {
  id: true, recordedAt: true, actorId: true, actorName: true, actorRole: true, replacesId: true, correctionReason: true,
  replacedBy: { select: { id: true } },
  temperature: true, pulse: true, respiration: true, spo2: true, systolic: true, diastolic: true, heightCm: true, weightKg: true,
} satisfies Prisma.OutpatientVitalSelect;
const amendmentFields = { id: true, reason: true, content: true, signedAt: true, signerName: true } satisfies Prisma.OutpatientNoteAmendmentSelect;
const noteFields = { version: true, subjective: true, objective: true, assessment: true, plan: true, authorName: true, updatedAt: true,
  signedAt: true, signedByName: true, amendments: { select: amendmentFields, orderBy: { id: 'asc' } } } satisfies Prisma.OutpatientNoteSelect;
export const clinicalAllergies = { id: true, substance: true, category: true, severity: true, reaction: true, recordedAt: true, actorName: true,
  resolution: { select: { reason: true, resolvedAt: true, actorName: true } } } satisfies Prisma.PatientAllergySelect;

function encounterScope(actor: Actor): Prisma.AppointmentWhereInput {
  if (actor.role === 'DOCTOR') return assignedAppointments(actor.id);
  if (actor.role === 'NURSE') return { status: 'CHECKED_IN', doctorId: { not: null } };
  throw new OutpatientError('Clinical staff access required.', 403);
}

async function findEncounter(tx: Prisma.TransactionClient, actor: Actor, id: number) {
  const visit = await tx.appointment.findFirst({ where: { id, patientId: { not: null }, ...encounterScope(actor) }, select: visitFields });
  if (!visit || visit.patientId === null) throw new OutpatientError('Linked outpatient encounter not found.', 404);
  return { ...visit, patientId: visit.patientId };
}

export async function readClinical(actor: Actor, id: number) {
  return prisma.$transaction(async tx => {
    const encounter = await findEncounter(tx, actor, id);
    const vitals = await tx.outpatientVital.findMany({ where: { appointmentId: id }, orderBy: { id: 'desc' }, select: vitalFieldsForRead });
    if (actor.role === 'NURSE') return { encounter, vitals, allergies: [], note: null };
    const allergies = await tx.patientAllergy.findMany({ where: { patientId: encounter.patientId }, orderBy: { id: 'desc' }, select: clinicalAllergies });
    const note = await tx.outpatientNote.findUnique({ where: { appointmentId: id }, select: noteFields });
    return { encounter, vitals, allergies, note };
  });
}

export async function nursingQueue() {
  return prisma.appointment.findMany({ where: { status: 'CHECKED_IN', doctorId: { not: null }, patientId: { not: null } },
    select: { ...visitFields, appointmentTime: true, doctor: { select: { name: true } } },
    orderBy: [{ appointmentDate: 'desc' }, { appointmentTime: 'asc' }, { id: 'desc' }] });
}

export async function writeClinical(actor: Actor, appointmentId: number, input: z.infer<typeof clinicalChange>) {
  if (!clinicalRoles.some(role => actor.role === role) || (actor.role !== 'DOCTOR' && input.action !== 'vitals')) {
    throw new OutpatientError('This action requires the assigned doctor.', 403);
  }
  return prisma.$transaction(async tx => {
    const encounter = await findEncounter(tx, actor, appointmentId);
    const attribution = { actorId: actor.id, actorName: actor.name };

    if (input.action === 'vitals') {
      const existing = await tx.outpatientVital.findUnique({ where: { requestKey: input.requestKey } });
      if (existing) {
        if (existing.actorId !== actor.id || existing.appointmentId !== appointmentId || existing.replacesId !== (input.replacesId ?? null) ||
          existing.correctionReason !== (input.reason ?? null) || vitalKeys.some(key => existing[key] !== (input.readings[key] ?? null))) {
          throw new OutpatientError('This measurement request key has already been used.');
        }
        return { id: existing.id };
      }
      if (encounter.status !== 'CHECKED_IN' && !(encounter.status === 'COMPLETED' && input.replacesId)) {
        throw new OutpatientError('Check in the patient before recording new vitals.');
      }
      if (input.replacesId) {
        const previous = await tx.outpatientVital.findFirst({ where: { id: input.replacesId, appointmentId, replacedBy: null }, select: { actorId: true } });
        if (!previous) throw new OutpatientError('The measurement was already corrected or belongs to a different encounter.');
        if (actor.role === 'NURSE' && previous.actorId !== actor.id) throw new OutpatientError('Nurses may correct their own measurements.', 403);
      }
      return tx.outpatientVital.create({ data: { ...input.readings, ...attribution, actorRole: actor.role!,
        appointmentId, requestKey: input.requestKey, replacesId: input.replacesId, correctionReason: input.reason }, select: { id: true } });
    }

    if (!writableStatuses.includes(encounter.status)) throw new OutpatientError('Check in the patient before charting the encounter.');
    if (input.action === 'allergy') {
      const substanceKey = input.substance.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ');
      const duplicate = await tx.patientAllergy.findFirst({ where: { patientId: encounter.patientId, substanceKey, category: input.category, resolution: null } });
      if (duplicate) throw new OutpatientError('An active allergy already exists for this substance and category.');
      return tx.patientAllergy.create({ data: { ...attribution, appointmentId, patientId: encounter.patientId, substance: input.substance,
        substanceKey, category: input.category, reaction: input.reaction || null, severity: input.severity }, select: { id: true } });
    }
    if (input.action === 'resolve-allergy') {
      const allergy = await tx.patientAllergy.findFirst({ where: { id: input.allergyId, patientId: encounter.patientId }, include: { resolution: true } });
      if (!allergy) throw new OutpatientError('Allergy not found for this patient.', 404);
      if (allergy.resolution) throw new OutpatientError('This allergy already has a resolution.');
      return tx.patientAllergyResolution.create({ data: { ...attribution, appointmentId, allergyId: allergy.id, reason: input.reason }, select: { allergyId: true } });
    }

    const note = await tx.outpatientNote.findUnique({ where: { appointmentId } });
    if (input.action === 'amend') {
      if (!note?.signedAt) throw new OutpatientError('Sign the encounter note before adding an amendment.');
      const previous = await tx.outpatientNoteAmendment.findUnique({ where: { requestKey: input.requestKey } });
      if (previous) {
        if (previous.noteId !== note.id || previous.signerId !== actor.id || previous.reason !== input.reason || previous.content !== input.content) {
          throw new OutpatientError('This amendment request key has already been used.');
        }
        return { id: previous.id };
      }
      return tx.outpatientNoteAmendment.create({ data: { noteId: note.id, reason: input.reason, content: input.content,
        signerId: actor.id, signerName: actor.name, requestKey: input.requestKey }, select: { id: true } });
    }
    if (note?.signedAt) throw new OutpatientError('The signed note is locked. Add a signed amendment.');
    if (input.version !== (note?.version ?? 0)) throw new OutpatientError('The draft changed. Reload the encounter and review the latest version before continuing.');
    if (input.action === 'draft') {
      const data = { ...input.sections, authorId: actor.id, authorName: actor.name };
      return note ? tx.outpatientNote.update({ where: { id: note.id }, data: { ...data, version: { increment: 1 } }, select: { version: true } }) :
        tx.outpatientNote.create({ data: { ...data, appointmentId }, select: { version: true } });
    }
    if (!note || ![note.subjective, note.objective, note.assessment, note.plan].every(Boolean)) {
      throw new OutpatientError('Save all four note sections before signing.');
    }
    return tx.outpatientNote.update({ where: { id: note.id }, data: { signedAt: new Date(), signedById: actor.id, signedByName: actor.name }, select: { version: true } });
  });
}

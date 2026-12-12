import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import prisma from '@/lib/dbConnect';
import { isManager } from '@/lib/hospital-operations';
import { OutpatientError } from '@/lib/outpatient-errors';
import { openTheatreStatuses } from '@/lib/theatre';
import { activePatient, canonicalPatientId } from '@/modules/patient/canonical-patient';
import { normalizeCnic } from '@/modules/patient/patient-identity';

export const registryId = z.int().positive().max(2147483647);
const reason = z.string().trim().min(1).max(1000);
const ids = { sourceId: registryId, targetId: registryId };
export const duplicateAction = z.discriminatedUnion('action', [
  z.object({ action: z.literal('dismiss'), ...ids, reason }),
  z.object({ action: z.literal('merge'), ...ids, reason, verified: z.literal(true),
    reviewToken: z.string().regex(/^[a-f0-9]{64}$/), requestKey: z.uuid() }),
]).refine(input => input.sourceId !== input.targetId);

type Actor = { id: string; name: string; role?: string | null };
const demographics = { firstName: true, lastName: true, phone: true, gender: true,
  cnic: true, dateOfBirth: true, location: true } satisfies Prisma.PatientSelect;
const summarySelect = { id: true, ...demographics,
  portalLink: { select: { userId: true, enabled: true, linkedAt: true } },
  portalInvite: { select: { userId: true, expiresAt: true } },
  facilityIdentity: { select: { key: true } },
  _count: { select: { appointments: true, careStays: true, prescriptions: true, labTestRequests: true,
    allergies: true, medicineRequests: true, testRequests: true, payerCoverages: true,
    theatreCases: true, maternityCases: true, bloodRequests: true, mergedPatients: true } },
} satisfies Prisma.PatientSelect;

const patientLinks = [
  ['Appointment', 'patientId'],
  ['Prescription', 'patientId'],
  ['MedicineRequest', 'patientId'],
  ['TestRequest', 'patientId'],
  ['LabTestRequest', 'patientId'],
  ['CareStay', 'patientId'],
  ['PayerCoverage', 'patientId'],
  ['PatientAllergy', 'patientId'],
  ['TheatreCase', 'patientId'],
  ['MaternityCase', 'patientId'],
  ['MaternityBirth', 'newbornId'],
  ['BloodRequest', 'patientId'],
] as const;

function requireManager(actor: Actor) {
  if (!isManager(actor.role)) throw new OutpatientError('Duplicate review requires an administrator.', 403);
}

const pair = (a: number, b: number) => ({ lowerId: Math.min(a, b), higherId: Math.max(a, b) });
const same = (a: string | null, b: string | null) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();
const phoneKey = (phone: string | null) => phone?.replace(/[ +()\-]/g, '') || null;
const birthday = (value: Date | null) => value?.toISOString().slice(0, 10) ?? null;

async function patientCard(tx: Prisma.TransactionClient, id: number) {
  const patient = await tx.patient.findUnique({ where: { id, ...activePatient }, select: summarySelect });
  if (!patient) throw new OutpatientError('Choose an active patient record from the registry.', 404);
  const [invoices, birth] = await Promise.all([
    tx.invoice.count({ where: { OR: [{ appointment: { patientId: id } }, { careStay: { patientId: id } }] } }),
    tx.maternityBirth.findUnique({ where: { newbornId: id }, select: { id: true, case: { select: { patientId: true } } } }),
  ]);
  return { ...patient, invoiceCount: invoices, birth };
}

async function comparePair(tx: Prisma.TransactionClient, sourceId: number, targetId: number) {
  if (sourceId === targetId) throw new OutpatientError('Choose two different patient numbers.', 400);
  const patients = [sourceId, targetId];
  const [source, target, care, maternity, appointments, theatre, dismissal] = await Promise.all([
    patientCard(tx, sourceId),
    patientCard(tx, targetId),
    tx.careStay.findMany({ where: { patientId: { in: patients }, endedAt: null }, select: { patientId: true } }),
    tx.maternityCase.findMany({ where: { patientId: { in: patients }, closedAt: null }, select: { patientId: true } }),
    tx.appointment.findMany({
      where: { patientId: { in: patients }, status: { in: ['SCHEDULED', 'CHECKED_IN'] }, appointmentDate: { not: null }, appointmentTime: { not: null } },
      select: { patientId: true, appointmentDate: true, appointmentTime: true },
    }),
    tx.theatreCase.findMany({ where: { patientId: { in: patients }, status: { in: openTheatreStatuses } },
      select: { patientId: true, startsAt: true, endsAt: true } }),
    tx.patientDuplicateDismissal.findUnique({ where: { lowerId_higherId: pair(sourceId, targetId) },
      select: { actorName: true, reason: true, createdAt: true } }),
  ]);
  const blockers: string[] = [];
  const sourceCnic = normalizeCnic(source.cnic) ?? source.cnic;
  const targetCnic = normalizeCnic(target.cnic) ?? target.cnic;
  if (sourceCnic && targetCnic && sourceCnic !== targetCnic) blockers.push('The identity numbers differ. Verify and correct the registry records before merging.');
  if (source.dateOfBirth && target.dateOfBirth && birthday(source.dateOfBirth) !== birthday(target.dateOfBirth)) {
    blockers.push('The dates of birth differ. Verify and correct the registry records before merging.');
  }
  if (new Set(care.map(row => row.patientId)).size > 1) blockers.push('Both patients have an open care episode. Resolve the duplicate active episode first.');
  if (new Set(maternity.map(row => row.patientId)).size > 1) blockers.push('Both patients have an open maternity case. Resolve the duplicate active case first.');
  if (source.birth && target.birth) blockers.push('Both patients have separate signed birth records. These records require individual review.');
  if (source.birth?.case.patientId === targetId || target.birth?.case.patientId === sourceId) {
    blockers.push('One record is the newborn of the other record. They cannot be merged.');
  }

  const sourceSlots = new Set(appointments.filter(row => row.patientId === sourceId)
    .map(row => row.appointmentDate?.toISOString() + ' ' + row.appointmentTime));
  if (appointments.some(row => row.patientId === targetId && sourceSlots.has(row.appointmentDate?.toISOString() + ' ' + row.appointmentTime))) {
    blockers.push('These patients have appointments in the same active slot. Resolve the scheduling conflict first.');
  }
  const sourceCases = theatre.filter(row => row.patientId === sourceId);
  if (theatre.some(row => row.patientId === targetId && sourceCases.some(other => row.startsAt < other.endsAt && other.startsAt < row.endsAt))) {
    blockers.push('These patients have overlapping open theatre bookings. Resolve the scheduling conflict first.');
  }
  const snapshot = { source, target, blockers, dismissal };
  const reviewToken = createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');
  return { ...snapshot, reviewToken };
}

function publicCard(patient: Awaited<ReturnType<typeof patientCard>>) {
  const { portalLink, portalInvite, facilityIdentity, birth, ...profile } = patient;
  return { ...profile, dateOfBirth: birthday(profile.dateOfBirth), portalLinked: !!portalLink,
    portalInvitation: Boolean(portalInvite && portalInvite.expiresAt > new Date()), facilityLinked: !!facilityIdentity, hasBirthRecord: !!birth };
}

export async function readDuplicateReview(actor: Actor, sourceId?: number, targetId?: number) {
  requireManager(actor);
  return prisma.$transaction(async tx => {
    if (!sourceId) {
      const recent = await tx.patientMerge.findMany({
        where: { completedAt: { not: null } }, take: 20, orderBy: { completedAt: 'desc' },
        select: { sourceId: true, targetId: true, actorName: true, reason: true, completedAt: true },
      });
      return { kind: 'recent' as const, recent };
    }
    if (targetId) {
      const { source, target, ...review } = await comparePair(tx, sourceId, targetId);
      return { kind: 'comparison' as const, source: publicCard(source), target: publicCard(target), ...review };
    }
    const source = await patientCard(tx, sourceId);
    const phone = phoneKey(source.phone);
    const birth = birthday(source.dateOfBirth);
    const first = source.firstName?.trim() || null;
    const last = source.lastName?.trim() || null;
    const ids = await tx.$queryRaw<{ id: number }[]>`
      WITH candidates AS (
        SELECT p.id,
          lower(trim(p."firstName")) = lower(${first}) AND lower(trim(p."lastName")) = lower(${last}) AS "nameMatch",
          replace(replace(replace(replace(replace(p."phone", ' ', ''), '+', ''), '-', ''), '(', ''), ')', '') = ${phone} AS "phoneMatch",
          (CASE WHEN typeof(p."dateOfBirth") = 'integer' THEN date(p."dateOfBirth" / 1000, 'unixepoch')
             ELSE date(p."dateOfBirth") END) = ${birth} AS "birthMatch"
        FROM "Patient" p WHERE p.id <> ${sourceId}
          AND NOT EXISTS (SELECT 1 FROM "PatientMerge" m WHERE m."sourceId" = p.id)
          AND NOT EXISTS (SELECT 1 FROM "PatientDuplicateDismissal" d
            WHERE d."lowerId" = min(p.id, ${sourceId}) AND d."higherId" = max(p.id, ${sourceId}))
      )
      SELECT id FROM candidates WHERE "nameMatch" OR "phoneMatch" OR "birthMatch"
      ORDER BY (coalesce("nameMatch", 0) * 4 + coalesce("phoneMatch", 0) * 2 + coalesce("birthMatch", 0)) DESC, id DESC LIMIT 25
    `;
    const rows = await tx.patient.findMany({ where: { id: { in: ids.map(row => Number(row.id)) } },
      select: { id: true, firstName: true, lastName: true, phone: true, dateOfBirth: true } });
    const candidates = ids.flatMap(({ id }) => {
      const row = rows.find(candidate => candidate.id === Number(id));
      if (!row) return [];
      return [{ ...row, dateOfBirth: birthday(row.dateOfBirth), signals: [
        same(source.firstName, row.firstName) && same(source.lastName, row.lastName) ? 'Same name' : null,
        phone && phone === phoneKey(row.phone) ? 'Same phone' : null,
        birth && birth === birthday(row.dateOfBirth) ? 'Same date of birth' : null,
      ].filter(Boolean) }];
    });
    return { kind: 'candidates' as const, source: publicCard(source), candidates };
  });
}

export async function changeDuplicate(actor: Actor, input: z.infer<typeof duplicateAction>) {
  requireManager(actor);
  const { sourceId, targetId } = input;
  return prisma.$transaction(async tx => {
    if (input.action === 'dismiss') {
      const keys = pair(sourceId, targetId);
      const existing = await tx.patientDuplicateDismissal.findUnique({ where: { lowerId_higherId: keys } });
      if (existing) return { dismissed: true };
      if (await tx.patient.count({ where: { id: { in: [sourceId, targetId] }, ...activePatient } }) !== 2) {
        throw new OutpatientError('Choose two active patient records.', 404);
      }
      await tx.patientDuplicateDismissal.create({ data: { ...keys, actorId: actor.id, actorName: actor.name, reason: input.reason } });
      return { dismissed: true };
    }
    const previous = await tx.patientMerge.findUnique({ where: { requestKey: input.requestKey } });
    if (previous) {
      if (previous.sourceId !== sourceId || previous.targetId !== targetId || previous.actorId !== actor.id || previous.reason !== input.reason)
        throw new OutpatientError('This merge request key was already used.');
      return { patientId: await canonicalPatientId(tx, targetId) ?? targetId, sourceId };
    }
    const review = await comparePair(tx, sourceId, targetId);
    if (review.reviewToken !== input.reviewToken) throw new OutpatientError('Patient details or linked records changed. Reload the comparison before merging.');
    if (review.blockers.length) throw new OutpatientError(review.blockers.join(' '));
    const { source, target } = review;
    const movedRecords = Object.fromEntries(await Promise.all(patientLinks.map(async ([table, column]) => {
      const rows = await tx.$queryRaw<{ id: number | bigint }[]>`
        SELECT "id" FROM ${Prisma.raw('"' + table + '"')} WHERE ${Prisma.raw('"' + column + '"')} = ${sourceId} ORDER BY "id"
      `;
      return [table, rows.map(row => Number(row.id))] as const;
    })));
    await tx.patientMerge.create({ data: { sourceId, targetId, actorId: actor.id, actorName: actor.name, reason: input.reason,
      requestKey: input.requestKey, snapshot: JSON.stringify({ ...review, movedRecords }) } });

    for (const [table, column] of patientLinks) {
      const identifier = Prisma.raw('"' + column + '"');
      await tx.$executeRaw`UPDATE ${Prisma.raw('"' + table + '"')} SET ${identifier} = ${targetId} WHERE ${identifier} = ${sourceId}`;
    }
    // Reconfirm portal access before exposing the combined chart.
    await tx.patientPortalLink.updateMany({ where: { patientId: { in: [sourceId, targetId] } }, data: { enabled: false } });
    await tx.patientPortalInvite.updateMany({ where: { patientId: { in: [sourceId, targetId] } }, data: { expiresAt: new Date(0) } });
    if (source.portalLink && !target.portalLink) {
      await tx.patientPortalLink.update({ where: { patientId: sourceId }, data: { patientId: targetId } });
    }
    if (source.facilityIdentity && !target.facilityIdentity) {
      await tx.facilityPatientIdentity.update({ where: { patientId: sourceId }, data: { patientId: targetId } });
    }

    if (source.cnic && !target.cnic) await tx.patient.update({ where: { id: sourceId }, data: { cnic: null } });
    await tx.patient.update({ where: { id: targetId }, data: {
      firstName: target.firstName || source.firstName, lastName: target.lastName || source.lastName,
      phone: target.phone || source.phone, gender: target.gender || source.gender, location: target.location || source.location,
      dateOfBirth: target.dateOfBirth ?? source.dateOfBirth, cnic: target.cnic || source.cnic,
    } });
    await tx.patientMerge.update({ where: { sourceId }, data: { completedAt: new Date() } });
    return { patientId: targetId, sourceId };
  }, { timeout: 15000 }).catch(error => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2002', 'P2028', 'P2034'].includes(error.code)) {
      throw new OutpatientError('Patient records changed during the review. Reload the comparison and try again.');
    }
    throw error;
  });
}

import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import prisma from '@/lib/dbConnect';
import { OutpatientError } from '@/lib/outpatient-errors';
import { bloodComponents, bloodGroups } from '@/lib/blood-bank-fields';

export const bloodRoles = ['SUPER_ADMIN', 'ADMIN', 'LAB_TECHNICIAN', 'DOCTOR', 'NURSE'] as const;
export const bloodStockRoles = ['SUPER_ADMIN', 'ADMIN', 'LAB_TECHNICIAN'] as const;
export const openBloodStatuses = ['REQUESTED', 'RESERVED', 'ISSUED', 'IN_PROGRESS'];
type Actor = { id: string; name: string; role?: string | null };
const id = z.int().positive();
const reference = z.string().trim().min(1).max(120);
const identifier = z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9._/-]{0,79}$/);
const note = z.string().trim().min(1).max(6000);
const timestamp = z.iso.datetime({ offset: true });
const operation = z.object({ requestKey: z.uuid() });
const requestOperation = operation.extend({ id });
export const bloodChange = z.discriminatedUnion('action', [
  operation.extend({ action: z.literal('donor'), reference: identifier, firstName: reference, lastName: reference, phone: reference.optional() }),
  operation.extend({ action: z.literal('donor-status'), donorId: id, active: z.boolean(), notes: note }),
  operation.extend({ action: z.literal('receive'), donorId: id, identifier, donationRef: identifier, component: z.enum(bloodComponents),
    group: z.enum(bloodGroups), storage: reference, collectedAt: timestamp, expiresAt: timestamp }),
  operation.extend({ action: z.literal('screen'), unitId: id, result: z.enum(['ACCEPTED', 'REJECTED']), reportRef: reference, notes: note }),
  operation.extend({ action: z.literal('discard'), unitId: id, notes: note }),
  operation.extend({ action: z.literal('request'), encounter: z.enum(['APPOINTMENT', 'STAY']), encounterId: id, nurseId: reference,
    component: z.enum(bloodComponents), indication: note }),
  requestOperation.extend({ action: z.literal('test'), unitId: id, specimenRef: reference, reportRef: reference,
    recipientGroup: z.enum(bloodGroups), outcome: z.enum(['COMPATIBLE', 'INCOMPATIBLE', 'INCONCLUSIVE']),
    validUntil: timestamp.optional(), notes: note })
    .refine(value => (value.outcome === 'COMPATIBLE') === Boolean(value.validUntil), 'Enter the lab-determined validity time for compatible results.'),
  requestOperation.extend({ action: z.enum(['release-reservation', 'issue', 'return', 'cancel', 'complete', 'stop', 'reaction']), notes: note }),
  requestOperation.extend({ action: z.literal('start'), verifiedPatientId: id, verifiedUnit: identifier, notes: note }),
]);

const access: Record<z.infer<typeof bloodChange>['action'], readonly string[]> = {
  donor: bloodStockRoles, 'donor-status': bloodStockRoles, receive: bloodStockRoles, discard: bloodStockRoles,
  screen: ['LAB_TECHNICIAN'], request: ['DOCTOR'], test: ['LAB_TECHNICIAN'], 'release-reservation': ['LAB_TECHNICIAN'],
  issue: ['LAB_TECHNICIAN'], return: ['LAB_TECHNICIAN'], cancel: ['DOCTOR', 'LAB_TECHNICIAN'],
  start: ['NURSE'], complete: ['NURSE'], stop: ['NURSE'], reaction: ['DOCTOR', 'NURSE'],
};
const activeNurse = { role: 'NURSE', status: 'ACTIVE', OR: [{ banned: false }, { banned: null }] } satisfies Prisma.UserWhereInput;
const unitFields = { id: true, identifier: true, component: true, group: true, status: true, expiresAt: true, storage: true } satisfies Prisma.BloodUnitSelect;
const actorFields = { actorName: true, recordedAt: true, kind: true, id: true, details: true, requestId: true } satisfies Prisma.BloodBankEventSelect;

function stockAccess(actor: Actor) { return bloodStockRoles.some(role => actor.role === role); }
function scope(actor: Actor): Prisma.BloodRequestWhereInput {
  if (stockAccess(actor)) return {};
  if (actor.role === 'DOCTOR') return { doctor: { userId: actor.id } };
  if (actor.role === 'NURSE') return { nurseId: actor.id };
  throw new OutpatientError('Blood bank staff access required.', 403);
}
function eligible(appointment: { status: string } | null, stay: { status: string; endedAt: Date | null } | null) {
  return appointment?.status === 'CHECKED_IN' || !!stay && !stay.endedAt && ['IN_TREATMENT', 'ADMITTED'].includes(stay.status);
}

export async function readBloodBank(actor: Actor, query: {
  id?: number; appointmentId?: number; stayId?: number; unitId?: number; stock: boolean; history: boolean; term: string;
}) {
  const { id, appointmentId, stayId, unitId, stock, history, term } = query;
  if (stock) {
    if (!stockAccess(actor)) throw new OutpatientError('Donor and inventory access requires blood bank staff.', 403);
    const now = new Date();
    const [donors, units, counts] = await Promise.all([
      prisma.bloodDonor.findMany({ where: term ? { OR: [{ reference: { contains: term } }, { lastName: { contains: term } }] } : {},
        orderBy: { id: 'desc' }, take: 60 }),
      prisma.bloodUnit.findMany({ where: { id: unitId, ...(term ? { OR: [{ identifier: { contains: term } }, { donationRef: { contains: term } }] } : {}) },
        orderBy: [{ expiresAt: 'asc' }, { id: 'desc' }], take: unitId ? 1 : 100,
        include: { donor: { select: { reference: true } }, ...(unitId ? { events: { select: actorFields, orderBy: { id: 'asc' as const } } } : {}) } }),
      prisma.bloodUnit.groupBy({ by: ['status'], _count: { _all: true }, orderBy: { status: 'asc' } }),
    ]);
    if (unitId && !units.length) throw new OutpatientError('Blood unit not found.', 404);
    const expiredAvailable = await prisma.bloodUnit.count({ where: { status: 'AVAILABLE', expiresAt: { lte: now } } });
    return { donors, units: units.map(unit => ({ ...unit, expired: unit.expiresAt <= now })), counts, expiredAvailable };
  }
  const [requests, nurses, available] = await Promise.all([
    prisma.bloodRequest.findMany({ where: { ...scope(actor), id, appointmentId, careStayId: stayId,
      ...(!id && !appointmentId && !stayId ? { status: history ? { notIn: openBloodStatuses } : { in: openBloodStatuses } } : {}) },
      include: { patient: { select: { id: true, firstName: true, lastName: true } }, doctor: { select: { name: true } },
        nurse: { select: { name: true } }, unit: { select: unitFields },
        ...(id ? { events: { select: actorFields, orderBy: { id: 'asc' as const } },
          tests: { orderBy: { id: 'asc' as const }, include: { unit: { select: unitFields } } } } : {}) },
      orderBy: { id: 'desc' }, take: id ? 1 : 100 }),
    actor.role === 'DOCTOR' ? prisma.user.findMany({ where: activeNurse, select: { id: true, name: true }, orderBy: { name: 'asc' } }) : [],
    actor.role === 'LAB_TECHNICIAN' && id ? prisma.bloodUnit.findMany({ where: { status: 'AVAILABLE', expiresAt: { gt: new Date() } },
      select: unitFields, orderBy: [{ expiresAt: 'asc' }, { id: 'asc' }] }) : [],
  ]);
  if (id && !requests.length) throw new OutpatientError('Transfusion request not found.', 404);
  return { requests, nurses, available };
}

export async function writeBloodBank(actor: Actor, input: z.infer<typeof bloodChange>) {
  if (!access[input.action].some(role => role === actor.role)) throw new OutpatientError('This action requires the responsible blood bank or clinical role.', 403);
  const { requestKey, action, ...entry } = input;
  const kind = action.toUpperCase().replaceAll('-', '_');
  const details = JSON.stringify(entry);
  const attribution = { actorId: actor.id, actorName: actor.name };
  return prisma.$transaction(async tx => {
    const save = async (links: { donorId?: number; unitId?: number; requestId?: number }) => {
      await tx.bloodBankEvent.create({ data: { ...links, ...attribution, requestKey, kind, details } });
      return { id: links.requestId ?? links.unitId ?? links.donorId };
    };
    const prior = await tx.bloodBankEvent.findUnique({ where: { requestKey } });
    if (prior) {
      if (prior.actorId !== actor.id || prior.kind !== kind || prior.details !== details) throw new OutpatientError('This request key is already in use.');
      if (prior.requestId && !await tx.bloodRequest.findFirst({ where: { id: prior.requestId, ...scope(actor) }, select: { id: true } })) throw new OutpatientError('Transfusion request not found.', 404);
      return { id: prior.requestId ?? prior.unitId ?? prior.donorId };
    }
    if (input.action === 'donor') {
      if (await tx.bloodDonor.findUnique({ where: { reference: input.reference }, select: { id: true } })) throw new OutpatientError('This donor reference is already registered.');
      const { reference, firstName, lastName, phone } = input;
      const donor = await tx.bloodDonor.create({ data: { reference, firstName, lastName, phone }, select: { id: true } });
      return save({ donorId: donor.id });
    }
    if (input.action === 'donor-status') {
      if (!(await tx.bloodDonor.updateMany({ where: { id: input.donorId }, data: { active: input.active } })).count) throw new OutpatientError('Donor not found.', 404);
      return save({ donorId: input.donorId });
    }
    if (input.action === 'receive') {
      const collectedAt = new Date(input.collectedAt), expiresAt = new Date(input.expiresAt);
      if (collectedAt > new Date() || expiresAt <= collectedAt) throw new OutpatientError('Enter a previous collection time and an expiry after collection.', 400);
      if (!await tx.bloodDonor.findFirst({ where: { id: input.donorId, active: true }, select: { id: true } })) throw new OutpatientError('Choose an active registered donor.', 404);
      if (await tx.bloodUnit.findUnique({ where: { identifier: input.identifier }, select: { id: true } })) throw new OutpatientError('This blood unit identifier is already registered.');
      const { donorId, identifier, donationRef, component, group, storage } = input;
      const unit = await tx.bloodUnit.create({ data: { donorId, identifier, donationRef, component, group, storage, collectedAt, expiresAt }, select: { id: true } });
      return save({ unitId: unit.id });
    }
    if (input.action === 'screen' || input.action === 'discard') {
      const unit = await tx.bloodUnit.findUnique({ where: { id: input.unitId } });
      if (!unit) throw new OutpatientError('Blood unit not found.', 404);
      const accepted = input.action === 'screen' && input.result === 'ACCEPTED';
      if (!(input.action === 'screen' ? unit.status === 'QUARANTINED' : ['QUARANTINED', 'AVAILABLE'].includes(unit.status))) {
        throw new OutpatientError('This unit cannot be reviewed or discarded at its current stage.');
      }
      if (accepted && unit.expiresAt <= new Date()) throw new OutpatientError('An expired unit cannot be made available.');
      await tx.bloodUnit.update({ where: { id: unit.id }, data: { status: accepted ? 'AVAILABLE' : 'DISCARDED' } });
      return save({ unitId: unit.id });
    }
    if (input.action === 'request') {
      const where = { id: input.encounterId, doctor: { userId: actor.id } };
      const appointment = input.encounter === 'APPOINTMENT' ? await tx.appointment.findFirst({ where }) : null;
      const stay = input.encounter === 'STAY' ? await tx.careStay.findFirst({ where }) : null;
      const patientId = appointment?.patientId ?? stay?.patientId;
      const doctorId = appointment?.doctorId ?? stay?.doctorId;
      if (!patientId || !doctorId || !eligible(appointment, stay)) throw new OutpatientError('Choose an assigned active encounter with a linked patient.', 404);
      if (!await tx.user.findFirst({ where: { id: input.nurseId, ...activeNurse }, select: { id: true } })) throw new OutpatientError('Choose an active nurse.', 400);
      const req = await tx.bloodRequest.create({ data: { patientId, doctorId, nurseId: input.nurseId, component: input.component,
        indication: input.indication, appointmentId: appointment?.id, careStayId: stay?.id }, select: { id: true } });
      return save({ requestId: req.id });
    }

    const current = await tx.bloodRequest.findFirst({ where: { id: input.id, ...scope(actor) }, include: {
      unit: true, appointment: { select: { status: true } }, careStay: { select: { status: true, endedAt: true } },
    } });
    if (!current) throw new OutpatientError('Transfusion request not found.', 404);
    const now = new Date();
    const reqUpdate: Prisma.BloodRequestUncheckedUpdateInput = {};
    const { status, unit } = current;
    let eventUnit = unit?.id;
    let nextUnitStatus: string | undefined;
    function requireStatus(...allowed: string[]) {
      if (!allowed.includes(status)) throw new OutpatientError('This action is unavailable at the current transfusion stage.');
    }
    if (input.action === 'test') {
      requireStatus('REQUESTED');
      const candidate = await tx.bloodUnit.findFirst({ where: { id: input.unitId, component: current.component, status: 'AVAILABLE',
        expiresAt: { gt: now } } });
      if (!candidate) throw new OutpatientError('Choose an available, unexpired unit for the requested component.');
      const validUntil = input.validUntil ? new Date(input.validUntil) : null;
      if (validUntil && validUntil <= now) throw new OutpatientError('The compatibility validity time must be in the future.', 400);
      if (await tx.bloodCompatibility.findUnique({ where: { requestId_unitId_reportRef: { requestId: current.id, unitId: candidate.id, reportRef: input.reportRef } } })) {
        throw new OutpatientError('This report reference was already recorded for the request and unit.');
      }
      await tx.bloodCompatibility.create({ data: { ...attribution, requestId: current.id, unitId: candidate.id,
        specimenRef: input.specimenRef, reportRef: input.reportRef, recipientGroup: input.recipientGroup,
        outcome: input.outcome, validUntil, notes: input.notes } });
      eventUnit = candidate.id;
      if (input.outcome === 'COMPATIBLE') {
        reqUpdate.status = 'RESERVED'; reqUpdate.unitId = candidate.id; nextUnitStatus = 'RESERVED';
      }
    } else if (input.action === 'release-reservation' || input.action === 'cancel' || input.action === 'return') {
      if (input.action === 'cancel') requireStatus('REQUESTED', 'RESERVED');
      else requireStatus(input.action === 'return' ? 'ISSUED' : 'RESERVED');
      reqUpdate.status = input.action === 'cancel' ? 'CANCELLED' : 'REQUESTED';
      reqUpdate.unitId = null;
      if (unit) nextUnitStatus = input.action === 'return' ? 'QUARANTINED' : 'AVAILABLE';
    } else if (input.action === 'issue' || input.action === 'start') {
      requireStatus(input.action === 'issue' ? 'RESERVED' : 'ISSUED');
      if (!unit || unit.expiresAt <= now) throw new OutpatientError('This blood unit has expired or is no longer assigned.');
      if (!eligible(current.appointment, current.careStay)) throw new OutpatientError('The patient must have an active encounter.');
      const test = await tx.bloodCompatibility.findFirst({ where: { requestId: current.id, unitId: unit.id },
        orderBy: { id: 'desc' }, select: { outcome: true, validUntil: true } });
      if (test?.outcome !== 'COMPATIBLE' || !test.validUntil || test.validUntil <= now) throw new OutpatientError('A current compatible laboratory result is required.');
      if (input.action === 'start') {
        if (input.verifiedPatientId !== current.patientId || input.verifiedUnit !== unit.identifier) throw new OutpatientError('The bedside patient or unit identifier does not match this request.');
        reqUpdate.status = 'IN_PROGRESS'; reqUpdate.startedAt = now; nextUnitStatus = 'IN_PROGRESS';
      } else { reqUpdate.status = 'ISSUED'; nextUnitStatus = 'ISSUED'; }
    } else if (input.action === 'reaction') {
      requireStatus('IN_PROGRESS', 'COMPLETED', 'STOPPED');
    } else {
      requireStatus('IN_PROGRESS');
      reqUpdate.status = input.action === 'stop' ? 'STOPPED' : 'COMPLETED';
      reqUpdate.endedAt = now;
      nextUnitStatus = 'TRANSFUSED';
    }
    if (nextUnitStatus && eventUnit) await tx.bloodUnit.update({ where: { id: eventUnit }, data: { status: nextUnitStatus } });
    if (Object.keys(reqUpdate).length) await tx.bloodRequest.update({ where: { id: current.id }, data: reqUpdate });
    return save({ requestId: current.id, unitId: eventUnit });
  });
}

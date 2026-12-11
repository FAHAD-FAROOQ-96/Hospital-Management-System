import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import prisma from '@/lib/dbConnect';
import { OutpatientError } from '@/lib/outpatient-errors';

export const theatreManagers = ['ADMIN', 'SUPER_ADMIN'] as const;
export const theatreRoles = [...theatreManagers, 'DOCTOR', 'NURSE'] as const;
export const openTheatreStatuses = ['SCHEDULED', 'PREPARED', 'IN_PROGRESS', 'RECOVERY'];
type Actor = { id: string; name: string; role?: string | null };
const id = z.int().positive();
const narrative = z.string().trim().min(1).max(8000);
const timestamp = z.iso.datetime({ offset: true });
const slot = z.object({
  theatreId: id, surgeonId: id, anaesthetistId: id.optional(), nurseId: z.string().trim().min(1).max(150),
  startsAt: timestamp, endsAt: timestamp, procedure: z.string().trim().min(1).max(200),
  priority: z.enum(['ELECTIVE', 'URGENT', 'EMERGENCY']),
});
export const theatreChange = z.discriminatedUnion('action', [
  z.object({ action: z.literal('room'), id: id.optional(), name: z.string().trim().min(1).max(80), enabled: z.boolean() }),
  slot.extend({ action: z.literal('schedule'), encounter: z.enum(['APPOINTMENT', 'STAY']), encounterId: id }),
  slot.extend({ action: z.literal('reschedule'), id, reason: narrative }),
  z.object({ action: z.literal('cancel'), id, reason: narrative }),
  z.object({ action: z.literal('prepare'), id, identityVerified: z.literal(true), siteVerified: z.literal(true),
    consentReference: z.string().trim().min(1).max(200), notes: narrative }),
  z.object({ action: z.literal('anaesthesia-pre'), id, assessment: narrative, plan: narrative }),
  z.object({ action: z.literal('start'), id, briefing: narrative }),
  z.object({ action: z.literal('intraoperative'), id, notes: narrative }),
  z.object({ action: z.literal('operation'), id, performed: narrative, findings: narrative, outcome: narrative, postoperativePlan: narrative }),
  z.object({ action: z.literal('anaesthesia-post'), id, technique: narrative, course: narrative, recoveryPlan: narrative }),
  z.object({ action: z.literal('handoff'), id, destination: z.string().trim().min(1).max(150), receivedBy: z.string().trim().min(1).max(150), recoveryNotes: narrative }),
  z.object({ action: z.literal('addendum'), id, reason: narrative, notes: narrative }),
]);

const activeAccount = { status: 'ACTIVE', OR: [{ banned: false }, { banned: null }] } satisfies Prisma.UserWhereInput;
const team = {
  theatre: { select: { name: true } }, patient: { select: { firstName: true, lastName: true } },
  surgeon: { select: { name: true, userId: true } }, anaesthetist: { select: { name: true, userId: true } },
  nurse: { select: { name: true } },
} satisfies Prisma.TheatreCaseInclude;
const schedulingEvents = ['SCHEDULE', 'RESCHEDULE', 'CANCEL'];

function isManager(actor: Actor) {
  return theatreManagers.some(role => role === actor.role);
}

function caseScope(actor: Actor): Prisma.TheatreCaseWhereInput {
  if (isManager(actor)) return {};
  if (actor.role === 'NURSE') return { nurseId: actor.id };
  if (actor.role === 'DOCTOR') return { OR: [{ surgeon: { userId: actor.id } }, { anaesthetist: { userId: actor.id } }] };
  throw new OutpatientError('Theatre staff access required.', 403);
}

export async function readTheatre(actor: Actor, id?: number, encounter?: { appointmentId?: number; careStayId?: number }, history = false) {
  const manager = isManager(actor);
  const [cases, rooms, doctors, nurses] = await Promise.all([
    prisma.theatreCase.findMany({ where: { AND: [caseScope(actor), { id, ...encounter,
      ...(!id && !encounter ? { status: history ? { notIn: openTheatreStatuses } : { in: openTheatreStatuses } } : {}) }] },
      include: { ...team, ...(id ? { events: { where: manager ? { kind: { in: schedulingEvents } } : undefined, orderBy: { id: 'asc' as const } } } : {}) },
      orderBy: { startsAt: history ? 'desc' : 'asc' }, take: id ? 1 : 100 }),
    manager ? prisma.operatingTheatre.findMany({ orderBy: { name: 'asc' } }) : [],
    manager ? prisma.doctor.findMany({ where: { user: { ...activeAccount, role: 'DOCTOR' } }, orderBy: { name: 'asc' },
      select: { id: true, name: true } }) : [],
    manager ? prisma.user.findMany({ where: { ...activeAccount, role: 'NURSE' }, orderBy: { name: 'asc' },
      select: { id: true, name: true } }) : [],
  ]);
  if (id && !cases.length) throw new OutpatientError('Theatre case not found.', 404);
  return { cases, rooms, doctors, nurses };
}

function audit(tx: Prisma.TransactionClient, caseId: number, actor: Actor, kind: string, details: object) {
  return tx.theatreEvent.create({ data: { caseId, kind, actorId: actor.id, actorName: actor.name, details: JSON.stringify(details) } });
}

type Slot = z.infer<typeof slot>;
function conflicts(patientId: number, booking: Pick<Slot,'theatreId'|'surgeonId'|'anaesthetistId'|'nurseId'>): Prisma.TheatreCaseWhereInput[] {
  const physicians = [booking.surgeonId, ...(booking.anaesthetistId ? [booking.anaesthetistId] : [])];
  return [{ theatreId: booking.theatreId }, { patientId }, { surgeonId: { in: physicians } },
    { anaesthetistId: { in: physicians } }, { nurseId: booking.nurseId }];
}

async function checkedSlot(tx: Prisma.TransactionClient, patientId: number, input: Slot, except?: number) {
  const startsAt = new Date(input.startsAt), endsAt = new Date(input.endsAt);
  if (startsAt < new Date() || endsAt <= startsAt || endsAt.getTime() - startsAt.getTime() > 86_400_000) {
    throw new OutpatientError('Choose a future window with a duration of up to 24 hours.', 400);
  }
  if (input.surgeonId === input.anaesthetistId) throw new OutpatientError('Choose separate surgeon and anaesthetist accounts.', 400);
  const physicianIds = [input.surgeonId, ...(input.anaesthetistId ? [input.anaesthetistId] : [])];
  if (!await tx.operatingTheatre.findFirst({ where: { id: input.theatreId, enabled: true }, select: { id: true } })) throw new OutpatientError('Choose an enabled theatre.', 400);
  if (await tx.doctor.count({ where: { id: { in: physicianIds }, user: { ...activeAccount, role: 'DOCTOR' } } }) !== physicianIds.length ||
      !await tx.user.findFirst({ where: { id: input.nurseId, ...activeAccount, role: 'NURSE' }, select: { id: true } })) {
    throw new OutpatientError('Choose active clinical staff for the case.', 400);
  }
  if (await tx.theatreCase.findFirst({ where: { id: except ? { not: except } : undefined, status: { in: openTheatreStatuses },
    startsAt: { lt: endsAt }, endsAt: { gt: startsAt }, OR: conflicts(patientId, input) }, select: { id: true } })) {
    throw new OutpatientError('Theatre, patient, or team member already booked during this window.');
  }
  return { theatreId: input.theatreId, surgeonId: input.surgeonId, anaesthetistId: input.anaesthetistId ?? null, nurseId: input.nurseId,
    procedure: input.procedure, priority: input.priority, startsAt, endsAt };
}

const scheduleActions = ['room', 'schedule', 'reschedule', 'cancel'];
export async function writeTheatre(actor: Actor, input: z.infer<typeof theatreChange>) {
  const management = scheduleActions.includes(input.action);
  if (management ? !isManager(actor) : (actor.role !== 'DOCTOR' && actor.role !== 'NURSE')) {
    throw new OutpatientError('This action requires the responsible theatre staff role.', 403);
  }
  return prisma.$transaction(async tx => {
    if (input.action === 'room') {
      const data = { name: input.name, enabled: input.enabled };
      if (await tx.operatingTheatre.findFirst({ where: { name: input.name, id: input.id ? { not: input.id } : undefined } })) throw new OutpatientError('A theatre with that name already exists.');
      if (!input.id) return tx.operatingTheatre.create({ data });
      if (!input.enabled && await tx.theatreCase.count({ where: { theatreId: input.id, status: { in: openTheatreStatuses } } })) {
        throw new OutpatientError('Resolve open cases before disabling this theatre.');
      }
      if (!(await tx.operatingTheatre.updateMany({ where: { id: input.id }, data })).count) throw new OutpatientError('Theatre not found.', 404);
      return { id: input.id };
    }

    if (input.action === 'schedule') {
      const where = { id: input.encounterId };
      const encounter = input.encounter === 'STAY' ?
        await tx.careStay.findFirst({ where: { ...where, status: 'ADMITTED', endedAt: null }, select: { patientId: true } }) :
        await tx.appointment.findFirst({ where: { ...where, status: { in: ['SCHEDULED', 'CHECKED_IN', 'COMPLETED'] } }, select: { patientId: true } });
      if (!encounter?.patientId) throw new OutpatientError('Choose a linked clinic appointment or an active inpatient admission.', 404);
      const data = await checkedSlot(tx, encounter.patientId, input);
      const booked = await tx.theatreCase.create({ data: { ...data, patientId: encounter.patientId,
        ...(input.encounter === 'STAY' ? { careStayId: input.encounterId } : { appointmentId: input.encounterId }) } });
      await audit(tx, booked.id, actor, 'SCHEDULE', data);
      return booked;
    }

    const selected = await tx.theatreCase.findFirst({ where: { AND: [{ id: input.id }, caseScope(actor)] },
      include: { ...team, events: { select: { kind: true } }, appointment: { select: { status: true, patientId: true } },
        careStay: { select: { status: true, endedAt: true, patientId: true } } } });
    if (!selected) throw new OutpatientError('Theatre case not found.', 404);
    const { id: caseId, status, appointment, careStay, patientId } = selected;
    if (input.action === 'reschedule') {
      if (status !== 'SCHEDULED') throw new OutpatientError('Only an unprepared case can be rescheduled.');
      const data = await checkedSlot(tx, selected.patientId, input, caseId);
      await audit(tx, caseId, actor, 'RESCHEDULE', { reason: input.reason, previous: {
        theatreId: selected.theatreId, startsAt: selected.startsAt, endsAt: selected.endsAt, procedure: selected.procedure,
        surgeonId: selected.surgeonId, anaesthetistId: selected.anaesthetistId, nurseId: selected.nurseId, priority: selected.priority,
      }, updated: data });
      return tx.theatreCase.update({ where: { id: caseId }, data });
    }
    if (input.action === 'cancel') {
      if (!['SCHEDULED', 'PREPARED'].includes(status)) throw new OutpatientError('Only cases that have not started can be cancelled.');
      await audit(tx, caseId, actor, 'CANCEL', { reason: input.reason });
      return tx.theatreCase.update({ where: { id: caseId }, data: { status: 'CANCELLED' } });
    }

    const surgeon = actor.role === 'DOCTOR' && selected.surgeon.userId === actor.id;
    const anaesthetist = actor.role === 'DOCTOR' && selected.anaesthetist?.userId === actor.id;
    const nurse = actor.role === 'NURSE' && selected.nurseId === actor.id;
    const has = (kind: string) => selected.events.some(event => event.kind === kind);
    function requireRole(allowed: boolean) {
      if (!allowed) throw new OutpatientError('This entry requires the assigned team member.', 403);
    }
    function requireStage(...allowed: string[]) {
      if (!allowed.includes(status)) throw new OutpatientError('This action is unavailable at the current stage.');
    }
    function readyEncounter() {
      const eligible = careStay ? careStay.patientId === patientId && careStay.status === 'ADMITTED' && !careStay.endedAt :
        appointment?.patientId === patientId && ['CHECKED_IN', 'COMPLETED'].includes(appointment.status);
      if (!eligible) throw new OutpatientError('The linked patient must be checked in or actively admitted.');
    }
    const data: Prisma.TheatreCaseUpdateInput = {};
    const now = new Date();
    switch (input.action) {
      case 'prepare':
        requireRole(nurse); requireStage('SCHEDULED'); readyEncounter(); data.status = 'PREPARED'; break;
      case 'anaesthesia-pre':
        requireRole(anaesthetist); requireStage('PREPARED');
        if (has('ANAESTHESIA_PRE')) throw new OutpatientError('The pre-anaesthesia assessment is already on file.');
        break;
      case 'start': {
        requireRole(surgeon); requireStage('PREPARED'); readyEncounter();
        if (selected.anaesthetistId && !has('ANAESTHESIA_PRE')) throw new OutpatientError('Record the pre-anaesthesia assessment first.');
        const resourceConflicts = conflicts(selected.patientId, { ...selected, anaesthetistId: selected.anaesthetistId ?? undefined });
        if (await tx.theatreCase.findFirst({ where: { id: { not: caseId },
          OR: [{ status: 'IN_PROGRESS', OR: resourceConflicts }, { status: 'RECOVERY', OR: resourceConflicts.slice(1) },
            { status: { in: ['SCHEDULED', 'PREPARED'] }, startsAt: { lte: now }, endsAt: { gt: now }, OR: resourceConflicts }] }, select: { id: true } })) {
          throw new OutpatientError('The theatre, patient, or team member is occupied by another case.');
        }
        data.status = 'IN_PROGRESS'; data.startedAt = now; break;
      }
      case 'intraoperative':
        requireRole(nurse); requireStage('IN_PROGRESS'); break;
      case 'operation':
        requireRole(surgeon); requireStage('IN_PROGRESS'); data.status = 'RECOVERY'; data.recoveryAt = now; break;
      case 'anaesthesia-post':
        requireRole(anaesthetist); requireStage('IN_PROGRESS', 'RECOVERY');
        if (has('ANAESTHESIA_POST')) throw new OutpatientError('The anaesthesia record is already on file.');
        break;
      case 'handoff':
        requireRole(nurse); requireStage('RECOVERY');
        if (selected.anaesthetistId && !has('ANAESTHESIA_POST')) throw new OutpatientError('Record the anaesthesia course before recovery handoff.');
        data.status = 'COMPLETED'; data.completedAt = now; break;
      case 'addendum':
        requireRole(surgeon || anaesthetist || nurse); requireStage('IN_PROGRESS', 'RECOVERY', 'COMPLETED'); break;
    }
    const { action, id, ...details } = input;
    await audit(tx, id, actor, action.replaceAll('-', '_').toUpperCase(), details);
    return Object.keys(data).length ? tx.theatreCase.update({ where: { id: caseId }, data }) : { id: caseId };
  });
}

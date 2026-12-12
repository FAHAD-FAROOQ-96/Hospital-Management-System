import { NextResponse } from 'next/server';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import prisma from '@/lib/dbConnect';
import { authorizeRoleApi } from '@/lib/server-auth';
import { appointmentReaderRoles, appointmentReadScope } from '@/lib/record-access';
import { hospitalDate } from '@/modules/appointment/calendar';
import { openTheatreStatuses } from '@/lib/theatre';
import { openBloodStatuses } from '@/lib/blood-bank';
import { reserveSchedule, scheduleSchema, SchedulingError } from '@/modules/appointment/scheduling';
import { appointmentSmsChanged } from '@/lib/appointment-reminders';

const actions = z.discriminatedUnion('action', [
  scheduleSchema.extend({ action: z.literal('reschedule') }),
  z.object({ action: z.literal('cancel'), reason: z.string().trim().min(1).max(500) }),
  z.object({ action: z.literal('no-show'), reason: z.string().trim().min(1).max(500) }),
  z.object({ action: z.literal('check-in') }),
  z.object({ action: z.literal('complete') }),
]);

export async function PATCH(request: Request, { params }: { params: Promise<{ appointmentId: string }> }) {
  const { denied, user } = await authorizeRoleApi(...appointmentReaderRoles);
  if (denied) return denied;
  const id = Number((await params).appointmentId);
  const parsed = actions.safeParse(await request.json().catch(() => null));
  if (!Number.isSafeInteger(id) || id < 1 || !parsed.success) {
    return NextResponse.json({ error: 'Invalid appointment or action.' }, { status: 400 });
  }
  const action = parsed.data;
  if ((user.role === 'DOCTOR' && action.action !== 'complete') || (user.role === 'RECEPTIONIST' && action.action === 'complete')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const result = await prisma.$transaction(async tx => {
      const visit = await tx.appointment.findUnique({ where: { id, AND: [appointmentReadScope(user)] } });
      if (!visit) throw new SchedulingError('Appointment not found.', 404);
      if (visit.status !== (action.action === 'complete' ? 'CHECKED_IN' : 'SCHEDULED')) {
        throw new SchedulingError('This action is no longer available for the appointment.');
      }
      if (action.action === 'check-in' && visit.appointmentDate && visit.appointmentDate.toISOString().slice(0, 10) !== hospitalDate()) {
        throw new SchedulingError('Check-in is available on the appointment date.');
      }
      if (action.action === 'no-show') {
        const date = visit.appointmentDate?.toISOString().slice(0, 10);
        const start = date && visit.appointmentTime ? Date.parse(date + 'T' + visit.appointmentTime + ':00+05:00') : NaN;
        if (Number.isFinite(start) ? Date.now() < start + 30 * 60_000 : !date || date >= hospitalDate()) {
          throw new SchedulingError('A no-show can be recorded after the appointment slot ends.');
        }
        if (await tx.bloodRequest.count({ where: { appointmentId: id, status: { in: openBloodStatuses } } })) {
          throw new SchedulingError('Resolve the linked transfusion request before marking this appointment as missed.');
        }
      }
      if ((action.action === 'cancel' || action.action === 'no-show') && await tx.theatreCase.count({ where: { appointmentId: id, status: { in: openTheatreStatuses } } })) {
        throw new SchedulingError('Resolve the linked theatre case before closing this appointment.');
      }
      if (action.action === 'complete' && await tx.bloodRequest.findFirst({ where: { appointmentId: id, status: { in: openBloodStatuses } }, select: { id: true } })) {
        throw new SchedulingError('Resolve the open transfusion request before completing this appointment.');
      }

      let data: Prisma.AppointmentUncheckedUpdateInput = {};
      let details: string | undefined;
      switch (action.action) {
        case 'reschedule': {
          if (!visit.patientId) throw new SchedulingError('Link the appointment to a patient first.');
          const schedule = { doctorId: action.doctorId, appointmentDate: action.appointmentDate, appointmentTime: action.appointmentTime };
          data = await reserveSchedule(tx, schedule, visit.patientId, id);
          details = JSON.stringify({
            from: { doctorId: visit.doctorId, date: visit.appointmentDate, time: visit.appointmentTime },
            to: { doctorId: schedule.doctorId, date: schedule.appointmentDate, time: schedule.appointmentTime },
          });
          break;
        }
        case 'check-in': data = { status: 'CHECKED_IN' }; break;
        case 'cancel': data = { status: 'CANCELLED' }; details = action.reason; break;
        case 'no-show': data = { status: 'NO_SHOW' }; details = action.reason; break;
        case 'complete': data = { status: 'COMPLETED' }; break;
      }
      const updated = await tx.appointment.update({ where: { id }, data });
      await tx.appointmentEvent.create({ data: { appointmentId: id, action: action.action, actorId: user.id, details } });
      if (action.action !== 'reschedule' || visit.appointmentDate?.getTime() !== updated.appointmentDate?.getTime() ||
          visit.appointmentTime !== updated.appointmentTime || visit.doctorId !== updated.doctorId) {
        await appointmentSmsChanged(tx, updated, action.action);
      }
      return { id: updated.id, status: updated.status, appointmentDate: updated.appointmentDate, appointmentTime: updated.appointmentTime, doctorId: updated.doctorId };
    });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof SchedulingError) return NextResponse.json({ error: error.message }, { status: error.status });
    throw error;
  }
}

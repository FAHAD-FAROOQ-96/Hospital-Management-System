import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { hospitalDate, hospitalTimeZone, slotMinutes, timeLabel, timeMinute } from './calendar';

export const scheduleSchema = z.object({
  doctorId: z.number().int().positive(),
  appointmentDate: z.iso.date(),
  appointmentTime: z.string().regex(/^(?:[01]\d|2[0-3]):(?:00|30)$/),
});

export type Schedule = z.infer<typeof scheduleSchema>;
export class SchedulingError extends Error {
  constructor(message: string, public status = 409) { super(message); }
}

function overlaps(time: string | null, target: number) {
  return time !== null && Math.abs(timeMinute(time) - target) < slotMinutes;
}

export async function availableSlots(db: Prisma.TransactionClient, doctorId: number, date: string, patientId?: number, excludeId?: number) {
  const day = new Date(date + 'T00:00:00.000Z');
  const nextDay = new Date(day.getTime() + 86_400_000);
  const today = hospitalDate();
  if (date < today) return [];
  const hours = await db.doctorAvailability.findUnique({ where: { doctorId_weekday: { doctorId, weekday: day.getUTCDay() } } });
  if (!hours) return [];
  const visits = await db.appointment.findMany({
    where: {
      id: excludeId === undefined ? undefined : { not: excludeId },
      appointmentDate: { gte: day, lt: nextDay },
      status: { notIn: ['CANCELLED', 'NO_SHOW'] },
      OR: [{ doctorId }, ...(patientId === undefined ? [] : [{ patientId }])],
    },
    select: { appointmentTime: true },
  });
  const clock = new Intl.DateTimeFormat('en-GB', { timeZone: hospitalTimeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
  const result: string[] = [];
  for (let start = hours.startMinute; start + slotMinutes <= hours.endMinute; start += slotMinutes) {
    if (date === today && start <= timeMinute(clock)) continue;
    if (!visits.some(visit => overlaps(visit.appointmentTime, start))) result.push(timeLabel(start));
  }
  return result;
}

export async function reserveSchedule(tx: Prisma.TransactionClient, schedule: Schedule, patientId: number, excludeId?: number) {
  const slots = await availableSlots(tx, schedule.doctorId, schedule.appointmentDate, patientId, excludeId);
  if (!slots.includes(schedule.appointmentTime)) throw new SchedulingError('This slot is unavailable. Choose another time.');
  return { ...schedule, appointmentDate: new Date(schedule.appointmentDate + 'T00:00:00.000Z') };
}

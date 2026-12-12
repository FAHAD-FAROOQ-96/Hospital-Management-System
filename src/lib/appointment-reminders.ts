import type { AppointmentSms, Prisma } from '@prisma/client';
import { OutpatientError } from '@/lib/outpatient-errors';

type Tx = Prisma.TransactionClient;
type Visit = { id: number; status: string; appointmentDate: Date | null; appointmentTime: string | null };
type Preference = { phone: string; revision: number };
type Kind = 'REMINDER' | 'RESCHEDULED' | 'CANCELLED';
const day = 86_400_000;

export function smsPhone(value: string) {
  const compact = value.trim().replace(/[ ()-]/g, '');
  const international = /^03\d{9}$/.test(compact) ? '+92' + compact.slice(1) : compact;
  return /^\+[1-9]\d{7,14}$/.test(international) ? international : null;
}

export function updateMessage(tx: Tx, id: string, status: string, code?: string, data: Prisma.AppointmentSmsUpdateInput = {}) {
  return tx.appointmentSms.update({ where: { id }, data: {
    ...data, status, code: code ?? null, events: { create: { status, code } },
  } });
}

function slot(visit: Visit) {
  if (!visit.appointmentDate || !visit.appointmentTime) return null;
  const visitDate = visit.appointmentDate.toISOString().slice(0, 10);
  const timestamp = Date.parse(visitDate + 'T' + visit.appointmentTime + ':00+05:00');
  return Number.isFinite(timestamp) ? { visitDate, visitTime: visit.appointmentTime, timestamp } : null;
}

async function supersedeQueued(tx: Tx, appointmentId: number, code: string) {
  const pending = await tx.appointmentSms.findMany({ where: { appointmentId, status: 'QUEUED' }, select: { id: true } });
  for (const { id } of pending) await updateMessage(tx, id, 'SUPERSEDED', code);
}

async function queue(tx: Tx, visit: Visit, preference: Preference, kind: Kind, now: Date) {
  const time = slot(visit);
  if (!time) return;
  const expiresAt = kind === 'CANCELLED' ? new Date(now.getTime() + day) : new Date(time.timestamp);
  if (expiresAt <= now) return;
  const availableAt = kind === 'REMINDER' ? new Date(Math.max(now.getTime(), time.timestamp - day)) : now;
  await tx.appointmentSms.create({ data: {
    appointmentId: visit.id, revision: preference.revision, phone: preference.phone, kind,
    visitDate: time.visitDate, visitTime: time.visitTime, availableAt, expiresAt, events: { create: { status: 'QUEUED' } },
  } });
}

export async function setAppointmentSms(tx: Tx, visit: Visit, actorId: string, enabled: boolean, recipient?: string) {
  const prior = await tx.appointmentSmsPreference.findUnique({ where: { appointmentId: visit.id } });
  if (!enabled) {
    if (!prior?.enabled) return;
    await supersedeQueued(tx, visit.id, 'OPTED_OUT');
    await tx.appointmentSmsPreference.update({ where: { appointmentId: visit.id }, data: { enabled: false, revision: { increment: 1 } } });
  } else {
    const phone = smsPhone(recipient ?? '');
    const now = new Date();
    const time = slot(visit);
    if (!phone) throw new OutpatientError('Enter a mobile number in 03xxxxxxxxx or international +country format.', 400);
    if (visit.status !== 'SCHEDULED' || !time || time.timestamp <= now.getTime()) throw new OutpatientError('Text reminders require a future scheduled appointment.');
    if (prior?.enabled && prior.phone === phone) return;
    await supersedeQueued(tx, visit.id, 'PREFERENCE_CHANGED');
    const values = { phone, enabled: true, enabledAt: now, enabledBy: actorId };
    const preference = await tx.appointmentSmsPreference.upsert({ where: { appointmentId: visit.id },
      create: { appointmentId: visit.id, ...values }, update: { ...values, revision: { increment: 1 } } });
    await queue(tx, visit, preference, 'REMINDER', now);
  }
  await tx.appointmentEvent.create({ data: { appointmentId: visit.id, actorId, action: enabled ? 'sms-opt-in' : 'sms-opt-out' } });
}

export async function appointmentSmsChanged(tx: Tx, visit: Visit, action: 'reschedule' | 'cancel' | 'check-in' | 'complete' | 'no-show') {
  const prior = await tx.appointmentSmsPreference.findUnique({ where: { appointmentId: visit.id } });
  if (!prior?.enabled) return;
  await supersedeQueued(tx, visit.id, 'APPOINTMENT_CHANGED');
  const preference = await tx.appointmentSmsPreference.update({ where: { appointmentId: visit.id }, data: { revision: { increment: 1 } } });
  const now = new Date();
  if (action === 'cancel') {
    await queue(tx, visit, preference, 'CANCELLED', now);
  } else if (action === 'reschedule') {
    await queue(tx, visit, preference, 'RESCHEDULED', now);
    const time = slot(visit);
    if (time && time.timestamp - day > now.getTime()) await queue(tx, visit, preference, 'REMINDER', now);
  }
}

export function matchesAppointment(message: AppointmentSms, appointment: Visit & { smsPreference: (Preference & { enabled: boolean }) | null }) {
  const preference = appointment.smsPreference;
  return !!preference?.enabled && preference.revision === message.revision && preference.phone === message.phone &&
    appointment.status === (message.kind === 'CANCELLED' ? 'CANCELLED' : 'SCHEDULED') &&
    slot(appointment)?.visitDate === message.visitDate && appointment.appointmentTime === message.visitTime;
}

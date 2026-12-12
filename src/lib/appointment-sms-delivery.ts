import { Prisma } from '@prisma/client';
import prisma from '@/lib/dbConnect';
import { matchesAppointment, updateMessage } from '@/lib/appointment-reminders';
import { sendAppointmentSms, smsProvider, type Delivery } from '@/lib/appointment-sms-provider';

type Tx = Prisma.TransactionClient;
const context = { appointment: { select: { id: true, status: true, appointmentDate: true, appointmentTime: true,
  smsPreference: { select: { enabled: true, phone: true, revision: true } },
} } } satisfies Prisma.AppointmentSmsInclude;
const acceptsProviderStatus = ['SENDING', 'UNKNOWN', 'ACCEPTED', 'SENT'];

export async function recordDelivery(id: string, result: Delivery) {
  return prisma.$transaction(async tx => {
    const message = await tx.appointmentSms.findUnique({ where: { id }, select: { status: true, providerSid: true } });
    if (!message || !acceptsProviderStatus.includes(message.status) || (message.providerSid && message.providerSid !== result.sid)) return;
    if (message.status === result.status || (message.status === 'SENT' && result.status === 'ACCEPTED')) return;
    await updateMessage(tx, id, result.status, result.code, { providerSid: result.sid });
  });
}

async function clearStale(tx: Tx, now: Date) {
  const expired = await tx.appointmentSms.findMany({
    where: { status: 'QUEUED', expiresAt: { lte: now } }, select: { id: true }, take: 25,
  });
  for (const { id } of expired) await updateMessage(tx, id, 'EXPIRED', 'SEND_WINDOW_CLOSED');
  const abandoned = await tx.appointmentSms.findMany({
    where: { status: 'SENDING', attemptedAt: { lte: new Date(now.getTime() - 120_000) } }, select: { id: true }, take: 25,
  });
  for (const { id } of abandoned) await updateMessage(tx, id, 'UNKNOWN', 'ATTEMPT_INTERRUPTED');
}

async function claim() {
  return prisma.$transaction(async tx => {
    const now = new Date();
    const message = await tx.appointmentSms.findFirst({
      where: { status: 'QUEUED', availableAt: { lte: now }, expiresAt: { gt: now }, appointment: {
        smsMessages: { none: { status: 'SENDING' } },
      } },
      orderBy: [{ availableAt: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }], include: context,
    });
    if (!message) return null;
    if (!matchesAppointment(message, message.appointment)) {
      await updateMessage(tx, message.id, 'SUPERSEDED', 'APPOINTMENT_CHANGED');
      return { id: message.id, claimed: false };
    }
    await updateMessage(tx, message.id, 'SENDING', undefined, { attempts: { increment: 1 }, attemptedAt: now });
    return { id: message.id, claimed: true };
  });
}

async function dispatch(id: string, provider: NonNullable<ReturnType<typeof smsProvider>>) {
  const message = await prisma.$transaction(async tx => {
    const current = await tx.appointmentSms.findUnique({ where: { id }, include: context });
    if (current?.status !== 'SENDING') return null;
    if (!matchesAppointment(current, current.appointment)) {
      await updateMessage(tx, id, 'SUPERSEDED', 'APPOINTMENT_CHANGED');
      return null;
    }
    if (current.expiresAt <= new Date()) {
      await updateMessage(tx, id, 'EXPIRED', 'SEND_WINDOW_CLOSED');
      return null;
    }
    return current;
  });
  if (!message) return;
  const result = await sendAppointmentSms(provider, message);
  if (result.kind === 'delivery') return recordDelivery(id, result.data);

  await prisma.$transaction(async tx => {
    const current = await tx.appointmentSms.findUnique({ where: { id }, include: context });
    if (current?.status !== 'SENDING') return;
    if (result.kind === 'retry') {
      if (!matchesAppointment(current, current.appointment)) {
        await updateMessage(tx, id, 'SUPERSEDED', 'APPOINTMENT_CHANGED');
        return;
      }
      const availableAt = new Date(Date.now() + current.attempts * 60_000);
      if (current.attempts < 3 && availableAt < current.expiresAt) {
        await updateMessage(tx, id, 'QUEUED', result.code, { availableAt });
        return;
      }
    }
    await updateMessage(tx, id, result.kind === 'unknown' ? 'UNKNOWN' : 'FAILED', result.code);
  });
}

export async function processAppointmentSms(provider: NonNullable<ReturnType<typeof smsProvider>>) {
  await prisma.$transaction(tx => clearStale(tx, new Date()));
  let attempted = 0;
  for (let index = 0; index < 4; index++) {
    const message = await claim();
    if (!message) break;
    if (message.claimed) {
      await dispatch(message.id, provider);
      attempted++;
    }
  }
  return { attempted };
}

export function temporaryWriteConflict(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && ['P1008', 'P2028', 'P2034'].includes(error.code);
}

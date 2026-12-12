import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/dbConnect';
import { authorizeRoleApi } from '@/lib/server-auth';
import { bookingRoles } from '@/lib/record-access';
import { setAppointmentSms } from '@/lib/appointment-reminders';
import { smsProvider } from '@/lib/appointment-sms-provider';
import { OutpatientError, outpatientErrorResponse } from '@/lib/outpatient-errors';

type Context = { params: Promise<{ appointmentId: string }> };
const idSchema = z.coerce.number().int().positive().max(2147483647);
const preference = z.discriminatedUnion('enabled', [
  z.object({ enabled: z.literal(true), phone: z.string().trim().min(1).max(40), consentConfirmed: z.literal(true) }),
  z.object({ enabled: z.literal(false) }),
]);
const privateResponse = { headers: { 'Cache-Control': 'private, no-store' } };

export async function GET(_: Request, { params }: Context) {
  const { denied } = await authorizeRoleApi(...bookingRoles);
  if (denied) return denied;
  const id = idSchema.safeParse((await params).appointmentId);
  if (!id.success) return NextResponse.json({ error: 'Invalid appointment number.' }, { status: 400 });
  const visit = await prisma.appointment.findUnique({ where: { id: id.data }, select: {
    id: true, status: true, firstName: true, lastName: true, phone: true, appointmentDate: true, appointmentTime: true,
    smsPreference: { select: { phone: true, enabled: true } },
    smsMessages: { take: 40, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: {
      id: true, phone: true, kind: true, status: true, code: true, visitDate: true, visitTime: true, availableAt: true, attempts: true,
      events: { orderBy: { id: 'asc' }, select: { id: true, status: true, code: true, createdAt: true } },
    } },
  } });
  if (!visit) return NextResponse.json({ error: 'Appointment not found.' }, { status: 404 });
  const { smsMessages, ...details } = visit;
  return NextResponse.json({
    ...details, configured: !!smsProvider(), messages: smsMessages.map(({ phone, ...message }) => ({ ...message, lastFour: phone.slice(-4) })),
  }, privateResponse);
}

export async function POST(request: Request, { params }: Context) {
  const { denied, user } = await authorizeRoleApi(...bookingRoles);
  if (denied) return denied;
  const id = idSchema.safeParse((await params).appointmentId);
  const input = preference.safeParse(await request.json().catch(() => null));
  if (!id.success || !input.success) return NextResponse.json({ error: 'Enter a mobile number and confirm the patient’s consent.' }, { status: 400 });
  try {
    await prisma.$transaction(async tx => {
      const visit = await tx.appointment.findUnique({ where: { id: id.data } });
      if (!visit) throw new OutpatientError('Appointment not found.', 404);
      await setAppointmentSms(tx, visit, user.id, input.data.enabled, input.data.enabled ? input.data.phone : undefined);
    });
    return NextResponse.json({ enabled: input.data.enabled }, privateResponse);
  } catch (error) {
    return outpatientErrorResponse(error);
  }
}

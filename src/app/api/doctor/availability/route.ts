import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/dbConnect';
import { authorizeRoleApi } from '@/lib/server-auth';
import { bookingRoles } from '@/lib/record-access';
import { availableSlots } from '@/modules/appointment/scheduling';

const doctorIdSchema = z.coerce.number().int().positive();
const hours = z.object({
  weekday: z.number().int().min(0).max(6),
  startMinute: z.number().int().min(0).max(1410).multipleOf(30),
  endMinute: z.number().int().min(30).max(1440).multipleOf(30),
}).refine(day => day.endMinute > day.startMinute);
const plan = z.object({ doctorId: z.number().int().positive(), days: z.array(hours).max(7) })
  .refine(value => new Set(value.days.map(day => day.weekday)).size === value.days.length);

export async function GET(request: Request) {
  const { denied, user } = await authorizeRoleApi(...bookingRoles);
  if (denied) return denied;
  const query = new URL(request.url).searchParams;
  const doctor = doctorIdSchema.safeParse(query.get('doctorId'));
  if (!doctor.success) return NextResponse.json({ error: 'Select a doctor.' }, { status: 400 });
  const date = query.get('date');
  if (date !== null) {
    if (!z.iso.date().safeParse(date).success) return NextResponse.json({ error: 'Select a valid date.' }, { status: 400 });
    const exclude = doctorIdSchema.safeParse(query.get('appointmentId'));
    return NextResponse.json({ slots: await availableSlots(prisma, doctor.data, date, undefined, exclude.data) });
  }
  if (user.role === 'RECEPTIONIST') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  return NextResponse.json(await prisma.doctorAvailability.findMany({ where: { doctorId: doctor.data }, orderBy: { weekday: 'asc' } }));
}

export async function PUT(request: Request) {
  const { denied } = await authorizeRoleApi('ADMIN', 'SUPER_ADMIN');
  if (denied) return denied;
  const parsed = plan.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Enter one valid 30-minute-aligned window per working day.' }, { status: 400 });
  const { doctorId, days } = parsed.data;
  if (!await prisma.doctor.findUnique({ where: { id: doctorId }, select: { id: true } })) {
    return NextResponse.json({ error: 'Doctor not found.' }, { status: 404 });
  }
  await prisma.$transaction([
    prisma.doctorAvailability.deleteMany({ where: { doctorId } }),
    prisma.doctorAvailability.createMany({ data: days.map(day => ({ doctorId, ...day })) }),
  ]);
  return NextResponse.json({ days });
}

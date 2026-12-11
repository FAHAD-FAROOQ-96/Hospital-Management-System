import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/dbConnect';
import { authorizeRoleApi } from '@/lib/server-auth';
import { pharmacyAction, pharmacyRoles, recordDispense } from '@/lib/pharmacy';
import { outpatientErrorResponse } from '@/lib/outpatient-errors';

export async function GET(request: Request) {
  const { denied } = await authorizeRoleApi(...pharmacyRoles);
  if (denied) return denied;
  const q = new URL(request.url).searchParams;
  const appointmentId = z.coerce.number().int().positive().safeParse(q.get('appointmentId'));
  const medicineId = z.coerce.number().int().positive().safeParse(q.get('medicineId'));
  if (appointmentId.success) {
    const appointment = await prisma.appointment.findUnique({ where: { id: appointmentId.data }, select: {
      id: true, firstName: true, lastName: true, prescription: { select: { medicines: { include: {
        medicine: { select: { medicineName: true, strength: true, stock: true, unitPriceMinor: true } },
        movements: { orderBy: { id: 'asc' }, select: { id: true, kind: true, quantityDelta: true, returnOfId: true } },
      } } } },
    } });
    return appointment ? NextResponse.json(appointment) : NextResponse.json({ error: 'Appointment not found.' }, { status: 404 });
  }
  if (medicineId.success) return NextResponse.json(await prisma.stockMovement.findMany({ where: { medicineId: medicineId.data }, orderBy: { id: 'desc' }, take: 50 }));
  const term = q.get('q')?.trim().slice(0, 100) ?? '';
  return NextResponse.json(await prisma.medicine.findMany({ where: { deletedAt: null, medicineName: { contains: term } }, orderBy: { medicineName: 'asc' }, take: 30,
    select: { id: true, medicineName: true, strength: true, stock: true, unitPriceMinor: true } }));
}

export async function POST(request: Request) {
  const { denied, user } = await authorizeRoleApi(...pharmacyRoles);
  if (denied) return denied;
  const input = pharmacyAction.safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: 'Enter a valid quantity and prescription item.' }, { status: 400 });
  try { return NextResponse.json(await recordDispense(user.id, input.data), { status: 201 }); }
  catch (error) { return outpatientErrorResponse(error); }
}

export async function PUT(request: Request) {
  const { denied } = await authorizeRoleApi('ADMIN', 'SUPER_ADMIN');
  if (denied) return denied;
  const input = z.object({ medicineId: z.number().int().positive(), unitPriceMinor: z.number().int().min(0).max(100000000) }).safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: 'Invalid unit price.' }, { status: 400 });
  const result = await prisma.medicine.updateMany({ where: { id: input.data.medicineId, deletedAt: null }, data: { unitPriceMinor: input.data.unitPriceMinor } });
  return result.count ? NextResponse.json({ success: true }) : NextResponse.json({ error: 'Medicine not found.' }, { status: 404 });
}

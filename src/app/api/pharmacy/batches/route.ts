import { NextResponse } from 'next/server';
import { authorizeRoleApi } from '@/lib/server-auth';
import prisma from '@/lib/dbConnect';
import { pharmacyRoles } from '@/lib/pharmacy';
import { batchChange, batchDisplay, stockBreakdown, writeBatch } from '@/lib/stock-batches';
import { hospitalDate } from '@/modules/appointment/calendar';
import { outpatientErrorResponse } from '@/lib/outpatient-errors';

export async function GET(request: Request) {
  const { denied } = await authorizeRoleApi(...pharmacyRoles);
  if (denied) return denied;
  const query = new URL(request.url).searchParams;
  const id = Number(query.get('medicineId'));
  if (query.has('medicineId') && (!Number.isSafeInteger(id) || id < 1)) return NextResponse.json({ error: 'Invalid medicine number.' }, { status: 400 });
  const term = query.get('q')?.trim().slice(0, 100) ?? '';
  const today = hospitalDate();
  const rows = await prisma.medicine.findMany({ where: { ...(id ? { id } : { deletedAt: null, medicineName: { contains: term } }) },
    orderBy: { medicineName: 'asc' }, take: 30, select: { id: true, medicineName: true, strength: true, stock: true, deletedAt: true,
      batches: { orderBy: [{ expiresOn: 'asc' }, { id: 'asc' }], select: batchDisplay } } });
  return NextResponse.json({ today, medicines: rows.map(row => ({ ...row, ...stockBreakdown(row.stock, row.batches, today) })) });
}

export async function POST(request: Request) {
  const { denied, user } = await authorizeRoleApi(...pharmacyRoles);
  if (denied) return denied;
  const input = batchChange.safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: 'Enter a valid lot, expiry date, quantity, or disposal reason.' }, { status: 400 });
  try { return NextResponse.json(await writeBatch(user.id, input.data), { status: 201 }); }
  catch (error) { return outpatientErrorResponse(error); }
}

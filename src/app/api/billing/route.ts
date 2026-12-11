import { NextResponse } from 'next/server';
import prisma from '@/lib/dbConnect';
import { authorizeRoleApi } from '@/lib/server-auth';
import { billableVisit, billingAction, billingRoles, writeBilling } from '@/lib/billing';
import { outpatientErrorResponse } from '@/lib/outpatient-errors';
import { hospitalDate } from '@/modules/appointment/calendar';

export async function GET(request: Request) {
  const { denied } = await authorizeRoleApi(...billingRoles);
  if (denied) return denied;
  const query = new URL(request.url).searchParams;
  if (query.has('collections')) {
    const start = new Date(`${hospitalDate()}T00:00:00+05:00`);
    const end = new Date(start.getTime() + 86_400_000);
    const totals = await prisma.invoicePayment.groupBy({ by: ['method'], where: { createdAt: { gte: start, lt: end } }, _sum: { amountMinor: true }, _count: true });
    return NextResponse.json(totals.map(row => ({ method: row.method, amountMinor: row._sum.amountMinor ?? 0, count: row._count })));
  }
  const id = Number(query.get('appointmentId'));
  if (!Number.isSafeInteger(id) || id < 1) return NextResponse.json({ error: 'Enter an appointment number.' }, { status: 400 });
  try { return NextResponse.json(await prisma.$transaction(tx => billableVisit(tx, id))); }
  catch (error) { return outpatientErrorResponse(error); }
}

export async function POST(request: Request) {
  const { denied, user } = await authorizeRoleApi(...billingRoles);
  if (denied) return denied;
  const parsed = billingAction.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid billing request.' }, { status: 400 });
  try { return NextResponse.json(await writeBilling(user.id, parsed.data), { status: 201 }); }
  catch (error) { return outpatientErrorResponse(error); }
}

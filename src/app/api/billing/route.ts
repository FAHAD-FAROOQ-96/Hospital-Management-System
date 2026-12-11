import { NextResponse } from 'next/server';
import prisma from '@/lib/dbConnect';
import { authorizeRoleApi } from '@/lib/server-auth';
import { billableStay, billableVisit, billingAction, billingRoles, writeBilling } from '@/lib/billing';
import { outpatientErrorResponse } from '@/lib/outpatient-errors';
import { hospitalDate } from '@/modules/appointment/calendar';

export async function GET(request: Request) {
  const { denied } = await authorizeRoleApi(...billingRoles);
  if (denied) return denied;
  const query = new URL(request.url).searchParams;
  if (query.has('collections')) {
    const start = new Date(`${hospitalDate()}T00:00:00+05:00`);
    const end = new Date(start.getTime() + 86_400_000);
    const range = { gte: start, lt: end };
    const [totals, refunds] = await prisma.$transaction([
      prisma.invoicePayment.groupBy({ by: ['method'], orderBy: { method: 'asc' }, where: { createdAt: range }, _sum: { amountMinor: true }, _count: true }),
      prisma.invoiceRefund.findMany({ where: { createdAt: range }, select: { amountMinor: true, payment: { select: { method: true } } } }),
    ]);
    const methods = new Set([...totals.map(row => row.method), ...refunds.map(row => row.payment.method)]);
    return NextResponse.json([...methods].map(method => {
      const payments = totals.find(row => row.method === method);
      const refundedMinor = refunds.filter(row => row.payment.method === method).reduce((sum, row) => sum + row.amountMinor, 0);
      return { method, amountMinor: (payments?._sum?.amountMinor ?? 0) - refundedMinor, count: payments?._count ?? 0, refundedMinor };
    }));
  }
  const inpatient = query.has('stayId');
  const id = Number(query.get(inpatient ? 'stayId' : 'appointmentId'));
  if (!Number.isSafeInteger(id) || id < 1) return NextResponse.json({ error: 'Enter a valid appointment or inpatient episode number.' }, { status: 400 });
  try {
    const result = inpatient ? await prisma.$transaction(tx => billableStay(tx, id)) : await prisma.$transaction(tx => billableVisit(tx, id));
    return NextResponse.json(result);
  }
  catch (error) { return outpatientErrorResponse(error); }
}

export async function POST(request: Request) {
  const { denied, user } = await authorizeRoleApi(...billingRoles);
  if (denied) return denied;
  const parsed = billingAction.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid billing request.' }, { status: 400 });
  if (['refund', 'inpatient-charge'].includes(parsed.data.action) && user.role === 'RECEPTIONIST') return NextResponse.json({ error: 'An administrator must authorize this transaction.' }, { status: 403 });
  try { return NextResponse.json(await writeBilling(user.id, parsed.data), { status: 201 }); }
  catch (error) { return outpatientErrorResponse(error); }
}

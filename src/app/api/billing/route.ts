import { NextResponse } from 'next/server';
import prisma from '@/lib/dbConnect';
import { authorizeRoleApi } from '@/lib/server-auth';
import { billableStay, billableVisit, billingAction, billingRoles, writeBilling } from '@/lib/billing';
import { outpatientErrorResponse } from '@/lib/outpatient-errors';
import { hospitalDate } from '@/modules/appointment/calendar';
import { byTender, cashierLedger } from '@/lib/cashier-ledger';

export async function GET(request: Request) {
  const { denied } = await authorizeRoleApi(...billingRoles);
  if (denied) return denied;
  const query = new URL(request.url).searchParams;
  if (query.has('collections')) {
    const totals = byTender(await cashierLedger(prisma, { date: hospitalDate() }));
    return NextResponse.json(totals.map(row => ({
      method: row.method, amountMinor: row.paidMinor - row.refundedMinor, count: row.paymentCount, refundedMinor: row.refundedMinor,
    })));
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

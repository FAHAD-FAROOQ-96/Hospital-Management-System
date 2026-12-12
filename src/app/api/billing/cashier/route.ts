import { NextResponse } from 'next/server';
import { billingRoles } from '@/lib/billing';
import { businessDate, cashierAction, readCashier, writeCashier } from '@/lib/cashier';
import { outpatientErrorResponse } from '@/lib/outpatient-errors';
import { authorizeRoleApi } from '@/lib/server-auth';
import { hospitalDate } from '@/modules/appointment/calendar';

export async function GET(request: Request) {
  const { denied, user } = await authorizeRoleApi(...billingRoles);
  if (denied) return denied;
  const date = businessDate.safeParse(new URL(request.url).searchParams.get('date') ?? hospitalDate());
  if (!date.success) return NextResponse.json({ error: 'Enter a valid business date.' }, { status: 400 });
  return NextResponse.json(await readCashier(user, date.data), { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: Request) {
  const { denied, user } = await authorizeRoleApi(...billingRoles);
  if (denied) return denied;
  const parsed = cashierAction.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid cashier request. Check the amounts and required fields.' }, { status: 400 });
  try {
    return NextResponse.json(await writeCashier(user, parsed.data));
  } catch (error) {
    return outpatientErrorResponse(error);
  }
}

import { NextResponse } from 'next/server';
import { authorizeRoleApi } from '@/lib/server-auth';
import { outpatientErrorResponse } from '@/lib/outpatient-errors';
import { numericQuery } from '@/lib/numeric-query';
import { billingRoles } from '@/lib/billing';
import { payerChange, readPayerWorkspace, changePayer } from '@/lib/payer-billing';

export async function GET(request: Request) {
  const { denied } = await authorizeRoleApi(...billingRoles);
  if (denied) return denied;
  try {
    const query = numericQuery(request, 'invoiceId', 'patientId');
    return NextResponse.json(await readPayerWorkspace(query.invoiceId, query.patientId));
  } catch (error) { return outpatientErrorResponse(error); }
}

export async function POST(request: Request) {
  const { denied, user } = await authorizeRoleApi(...billingRoles);
  if (denied) return denied;
  const parsed = payerChange.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues.map(issue => issue.path.join('.') + ': ' + issue.message).join(' · ') }, { status: 400 });
  try { return NextResponse.json(await changePayer(user, parsed.data), { status: 201 }); }
  catch (error) { return outpatientErrorResponse(error); }
}

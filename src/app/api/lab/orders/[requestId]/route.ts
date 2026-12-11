import { NextResponse } from 'next/server';
import { authorizeRoleApi } from '@/lib/server-auth';
import { labStaffRoles } from '@/lib/record-access';
import { changeLabOrder, labChange } from '@/lib/lab-order';
import { outpatientErrorResponse } from '@/lib/outpatient-errors';

export async function PATCH(request: Request, { params }: { params: Promise<{ requestId: string }> }) {
  const { denied, user } = await authorizeRoleApi(...labStaffRoles);
  if (denied) return denied;
  const id = Number((await params).requestId);
  const input = labChange.safeParse(await request.json().catch(() => null));
  if (!input.success || !Number.isSafeInteger(id) || id < 1) return NextResponse.json({ error: 'Invalid lab order update.' }, { status: 400 });
  try { return NextResponse.json(await changeLabOrder(id, user.id, input.data)); }
  catch (error) { return outpatientErrorResponse(error); }
}

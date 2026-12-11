import { NextResponse } from 'next/server';
import { authorizeRoleApi } from '@/lib/server-auth';
import { readTransfers, transferChange, writeTransfer } from '@/lib/facility-transfers';
import { numericQuery } from '@/lib/numeric-query';
import { outpatientErrorResponse } from '@/lib/outpatient-errors';

const privateResponse = { headers: { 'Cache-Control': 'private, no-store' } };
export async function GET(request: Request) {
  const { user, denied } = await authorizeRoleApi('DOCTOR');
  if (denied) return denied;
  try {
    const { stayId } = numericQuery(request, 'stayId');
    return NextResponse.json(await readTransfers(user, stayId), privateResponse);
  } catch (error) { return outpatientErrorResponse(error); }
}

export async function POST(request: Request) {
  const { user, denied } = await authorizeRoleApi('DOCTOR');
  if (denied) return denied;
  const parsed = transferChange.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Check the transfer details and the pasted packet.' }, { ...privateResponse, status: 400 });
  try { return NextResponse.json(await writeTransfer(user, parsed.data), { ...privateResponse, status: parsed.data.action === 'preview' ? 200 : 201 }); }
  catch (error) { return outpatientErrorResponse(error); }
}

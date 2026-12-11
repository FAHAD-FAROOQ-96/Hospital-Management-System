import { NextResponse } from 'next/server';
import { authorizeRoleApi } from '@/lib/server-auth';
import { changeMedication, marReaders, medicationChange, readMedicationChart } from '@/lib/inpatient-medication';
import { outpatientErrorResponse } from '@/lib/outpatient-errors';

type Params = { params: Promise<{ stayId: string }> };

export async function GET(_request: Request, { params }: Params) {
  const { denied, user } = await authorizeRoleApi(...marReaders);
  if (denied) return denied;
  const id = Number((await params).stayId);
  if (!Number.isSafeInteger(id) || id < 1) return NextResponse.json({ error: 'Invalid care episode.' }, { status: 400 });
  try { return NextResponse.json(await readMedicationChart(id, user)); }
  catch (error) { return outpatientErrorResponse(error); }
}

export async function POST(request: Request, { params }: Params) {
  const { denied, user } = await authorizeRoleApi('DOCTOR', 'NURSE');
  if (denied) return denied;
  const id = Number((await params).stayId);
  const input = medicationChange.safeParse(await request.json().catch(() => null));
  if (!Number.isSafeInteger(id) || id < 1 || !input.success) return NextResponse.json({ error: 'Check the medication order and required details.' }, { status: 400 });
  try { return NextResponse.json(await changeMedication(id, user, input.data)); }
  catch (error) { return outpatientErrorResponse(error); }
}

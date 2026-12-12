import { NextResponse } from 'next/server';
import { recordRead } from '@/lib/record-audit';
import { authorizeRoleApi } from '@/lib/server-auth';
import { clinicalChange, clinicalRoles, readClinical, writeClinical } from '@/lib/outpatient-clinical';
import { outpatientErrorResponse } from '@/lib/outpatient-errors';

type Context = { params: Promise<{ appointmentId: string }> };
const privateResponse = { headers: { 'Cache-Control': 'private, no-store' } };

export async function GET(_: Request, { params }: Context) {
  const { denied, user } = await authorizeRoleApi(...clinicalRoles);
  if (denied) return denied;
  const id = Number((await params).appointmentId);
  if (!Number.isSafeInteger(id) || id < 1) return NextResponse.json({ error: 'Invalid appointment number.' }, { status: 400 });
  try {
    const chart = await readClinical(user, id);
    await recordRead(user, 'CLINICAL_CHART', id);
    return NextResponse.json(chart, privateResponse);
  }
  catch (error) { return outpatientErrorResponse(error); }
}

export async function POST(request: Request, { params }: Context) {
  const { denied, user } = await authorizeRoleApi(...clinicalRoles);
  if (denied) return denied;
  const id = Number((await params).appointmentId);
  if (!Number.isSafeInteger(id) || id < 1) return NextResponse.json({ error: 'Invalid appointment number.' }, { status: 400 });
  const input = clinicalChange.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json({ error: input.error.issues.map(issue => issue.path.length ? `${issue.path.join('.')} · ${issue.message}` : issue.message).join(' ') }, { status: 400 });
  }
  try { return NextResponse.json(await writeClinical(user, id, input.data), { ...privateResponse, status: 201 }); }
  catch (error) { return outpatientErrorResponse(error); }
}

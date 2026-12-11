import { NextResponse } from 'next/server';
import { authorizeRoleApi } from '@/lib/server-auth';
import { labReaderRoles } from '@/lib/record-access';
import { reportSafetyChange, writeReportSafety } from '@/lib/lab-report-safety';
import { outpatientErrorResponse } from '@/lib/outpatient-errors';

export async function POST(request: Request, { params }: { params: Promise<{ requestId: string }> }) {
  const { denied, user } = await authorizeRoleApi(...labReaderRoles);
  if (denied) return denied;
  const id = Number((await params).requestId);
  const input = reportSafetyChange.safeParse(await request.json().catch(() => null));
  if (!input.success || !Number.isSafeInteger(id) || id < 1) return NextResponse.json({ error: 'Invalid lab safety action.' }, { status: 400 });
  try {
    await writeReportSafety(user, id, input.data);
    return NextResponse.json({ saved: true }, { status: 201, headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) { return outpatientErrorResponse(error); }
}

import { NextResponse } from 'next/server';
import { authorizeRoleApi } from '@/lib/server-auth';
import { exchangeFacilityReport, facilityReport, facilityReportChange, reporterRoles } from '@/lib/facility-reports';
import { outpatientErrorResponse } from '@/lib/outpatient-errors';

const privateResponse = { headers: { 'Cache-Control': 'private, no-store' } };
export async function GET(request: Request) {
  const { denied } = await authorizeRoleApi(...reporterRoles);
  if (denied) return denied;
  const query = new URL(request.url).searchParams;
  try { return NextResponse.json(await facilityReport(query.get('from') ?? undefined, query.get('to') ?? undefined), privateResponse); }
  catch (error) { return outpatientErrorResponse(error); }
}
export async function POST(request: Request) {
  const { user, denied } = await authorizeRoleApi(...reporterRoles);
  if (denied) return denied;
  const parsed = facilityReportChange.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Enter a reporting period or a valid report packet.' }, { ...privateResponse, status: 400 });
  try { return NextResponse.json(await exchangeFacilityReport(user.id, parsed.data), privateResponse); }
  catch (error) { return outpatientErrorResponse(error); }
}

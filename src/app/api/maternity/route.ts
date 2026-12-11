import { NextResponse } from 'next/server';
import { authorizeRoleApi } from '@/lib/server-auth';
import { maternityChange, maternityRoles, readMaternity, writeMaternity } from '@/lib/maternity';
import { numericQuery } from '@/lib/numeric-query';
import { outpatientErrorResponse } from '@/lib/outpatient-errors';

const privateResponse = { headers: { 'Cache-Control': 'private, no-store' } };

export async function GET(request: Request) {
  const { denied, user } = await authorizeRoleApi(...maternityRoles);
  if (denied) return denied;
  try {
    const { id, appointmentId, stayId } = numericQuery(request, 'id', 'appointmentId', 'stayId');
    if ([id, appointmentId, stayId].filter(Boolean).length > 1) return NextResponse.json({ error: 'Choose one case or encounter.' }, { status: 400 });
    const history = new URL(request.url).searchParams.has('history');
    return NextResponse.json(await readMaternity(user, id, appointmentId, stayId, history), privateResponse);
  } catch (error) { return outpatientErrorResponse(error); }
}

export async function POST(request: Request) {
  const { denied, user } = await authorizeRoleApi(...maternityRoles);
  if (denied) return denied;
  const parsed = maternityChange.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues.map(issue => issue.path.length ? issue.path.join('.') + ' · ' + issue.message : issue.message).join(' ') }, { status: 400 });
  try { return NextResponse.json(await writeMaternity(user, parsed.data), { ...privateResponse, status: 201 }); }
  catch (error) { return outpatientErrorResponse(error); }
}

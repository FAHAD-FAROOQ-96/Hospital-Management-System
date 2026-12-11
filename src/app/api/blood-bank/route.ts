import { NextResponse } from 'next/server';
import { authorizeRoleApi } from '@/lib/server-auth';
import { bloodChange, bloodRoles, readBloodBank, writeBloodBank } from '@/lib/blood-bank';
import { numericQuery } from '@/lib/numeric-query';
import { outpatientErrorResponse } from '@/lib/outpatient-errors';

const privateResponse = { headers: { 'Cache-Control': 'private, no-store' } };

export async function GET(request: Request) {
  const { denied, user } = await authorizeRoleApi(...bloodRoles);
  if (denied) return denied;
  try {
    const { id, appointmentId, stayId, unitId } = numericQuery(request, 'id', 'appointmentId', 'stayId', 'unitId');
    if ([id, appointmentId, stayId, unitId].filter(Boolean).length > 1) return NextResponse.json({ error: 'Choose one record number.' }, { status: 400 });
    const query = new URL(request.url).searchParams;
    return NextResponse.json(await readBloodBank(user, { id, appointmentId, stayId, unitId, stock: query.get('view') === 'stock' || !!unitId,
      history: query.has('history'), term: query.get('q')?.trim().slice(0, 80) ?? '' }), privateResponse);
  } catch (error) { return outpatientErrorResponse(error); }
}

export async function POST(request: Request) {
  const { denied, user } = await authorizeRoleApi(...bloodRoles);
  if (denied) return denied;
  const parsed = bloodChange.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues.map(issue => issue.path.length ? issue.path.join('.') + ' · ' + issue.message : issue.message).join(' ') }, { status: 400 });
  try { return NextResponse.json(await writeBloodBank(user, parsed.data), { ...privateResponse, status: 201 }); }
  catch (error) { return outpatientErrorResponse(error); }
}

import { NextResponse } from 'next/server';
import { authorizeRoleApi } from '@/lib/server-auth';
import { changeIcu, icuChange, icuClinicalRoles, readIcu } from '@/lib/icu';
import { numericQuery } from '@/lib/numeric-query';
import { outpatientErrorResponse } from '@/lib/outpatient-errors';

type Context = { params: Promise<{ stayId: string }> };
const privateResponse = { headers: { 'Cache-Control': 'private, no-store' } };

export async function GET(request: Request, { params }: Context) {
  const { denied, user } = await authorizeRoleApi(...icuClinicalRoles);
  if (denied) return denied;
  const id = Number((await params).stayId);
  if (!Number.isSafeInteger(id) || id < 1) return NextResponse.json({ error: 'Invalid care episode.' }, { status: 400 });
  try {
    const { episodeId, page } = numericQuery(request, 'episodeId', 'page');
    if (page && page > 100000) return NextResponse.json({ error: 'Invalid chart page.' }, { status: 400 });
    return NextResponse.json(await readIcu(id, user, episodeId, page), privateResponse);
  } catch (error) { return outpatientErrorResponse(error); }
}

export async function POST(request: Request, { params }: Context) {
  const { denied, user } = await authorizeRoleApi(...icuClinicalRoles);
  if (denied) return denied;
  const id = Number((await params).stayId);
  const parse = icuChange.safeParse(await request.json().catch(() => null));
  if (!Number.isSafeInteger(id) || id < 1 || !parse.success) {
    const error = parse.success ? 'Invalid care episode.' : parse.error.issues.map(issue => issue.message).join(' ');
    return NextResponse.json({ error }, { status: 400 });
  }
  try { return NextResponse.json(await changeIcu(id, user, parse.data), { ...privateResponse, status: 201 }); }
  catch (error) { return outpatientErrorResponse(error); }
}

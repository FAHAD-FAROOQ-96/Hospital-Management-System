import { NextResponse } from 'next/server';
import { authorizeRoleApi } from '@/lib/server-auth';
import { outpatientErrorResponse } from '@/lib/outpatient-errors';
import { numericQuery } from '@/lib/numeric-query';
import { imagingReaders } from '@/lib/radiology';
import { imagingChange, readImaging, changeImaging } from '@/lib/radiology';

export async function GET(request: Request) {
  const { denied, user } = await authorizeRoleApi(...imagingReaders);
  if (denied) return denied;
  try {
    const query = numericQuery(request, 'id');
    return NextResponse.json(await readImaging(user, query.id));
  } catch (error) { return outpatientErrorResponse(error); }
}

export async function POST(request: Request) {
  const { denied, user } = await authorizeRoleApi(...imagingReaders);
  if (denied) return denied;
  const parsed = imagingChange.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues.map(issue => issue.path.join('.') + ': ' + issue.message).join(' · ') }, { status: 400 });
  try { return NextResponse.json(await changeImaging(user, parsed.data), { status: 201 }); }
  catch (error) { return outpatientErrorResponse(error); }
}

import { NextResponse } from 'next/server';
import { authorizeRoleApi } from '@/lib/server-auth';
import { outpatientErrorResponse } from '@/lib/outpatient-errors';
import { numericQuery } from '@/lib/numeric-query';
import { labStaffRoles } from '@/lib/record-access';
import { externalLabChange, readExternalLabs, changeExternalLab } from '@/lib/external-labs';

export async function GET(request: Request) {
  const { denied } = await authorizeRoleApi(...labStaffRoles);
  if (denied) return denied;
  try {
    const query = numericQuery(request, 'id');
    return NextResponse.json(await readExternalLabs(query.id));
  } catch (error) { return outpatientErrorResponse(error); }
}

export async function POST(request: Request) {
  const { denied, user } = await authorizeRoleApi(...labStaffRoles);
  if (denied) return denied;
  const parsed = externalLabChange.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues.map(issue => issue.path.join('.') + ': ' + issue.message).join(' · ') }, { status: 400 });
  try { return NextResponse.json(await changeExternalLab(user, parsed.data), { status: 201 }); }
  catch (error) { return outpatientErrorResponse(error); }
}

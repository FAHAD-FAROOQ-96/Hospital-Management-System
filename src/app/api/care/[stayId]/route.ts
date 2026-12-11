import { NextResponse } from 'next/server';
import prisma from '@/lib/dbConnect';
import { authorizeRoleApi } from '@/lib/server-auth';
import { canSeeClinical, careChangeSchema, careOverview, careRoles, changeCareStay, doctorScope } from '@/lib/care';
import { outpatientErrorResponse } from '@/lib/outpatient-errors';

type Params = { params: Promise<{ stayId: string }> };

export async function GET(_request: Request, { params }: Params) {
  const { denied, user } = await authorizeRoleApi(...careRoles);
  if (denied) return denied;
  const id = Number((await params).stayId);
  if (!Number.isSafeInteger(id) || id < 1) return NextResponse.json({ error: 'Invalid care episode.' }, { status: 400 });
  const clinical = canSeeClinical(user);
  const stay = await prisma.careStay.findUnique({ where: { id, AND: [doctorScope(user)] }, include: {
    ...careOverview, events: { where: clinical ? undefined : { kind: { in: ['ARRIVAL', 'ASSIGN', 'ADMIT', 'TRANSFER', 'ICU_ADMIT', 'ICU_TRANSFER', 'ICU_STEPDOWN', 'DISCHARGE', 'LEFT'] } }, orderBy: { id: 'asc' } },
  } });
  if (!stay) return NextResponse.json({ error: 'Care episode not found.' }, { status: 404 });
  return NextResponse.json(clinical ? stay : { ...stay, arrivalReason: null, events: stay.events.map(event => ({ ...event, note: null, data: null })) });
}

export async function PATCH(request: Request, { params }: Params) {
  const { denied, user } = await authorizeRoleApi(...careRoles);
  if (denied) return denied;
  const id = Number((await params).stayId);
  const input = careChangeSchema.safeParse(await request.json().catch(() => null));
  if (!Number.isSafeInteger(id) || id < 1 || !input.success) return NextResponse.json({ error: 'Invalid care update. Check required details and observations.' }, { status: 400 });
  try {
    const stay = await changeCareStay(id, user, input.data);
    return NextResponse.json({ id: stay.id, status: stay.status });
  } catch (error) { return outpatientErrorResponse(error); }
}

import { NextResponse } from 'next/server';
import { authorizeRoleApi } from '@/lib/server-auth';
import { theatreChange, theatreRoles, readTheatre, writeTheatre } from '@/lib/theatre';
import { numericQuery } from '@/lib/numeric-query';
import { outpatientErrorResponse } from '@/lib/outpatient-errors';

const privateResponse = { headers: { 'Cache-Control': 'private, no-store' } };

export async function GET(request: Request) {
  const { denied, user } = await authorizeRoleApi(...theatreRoles);
  if (denied) return denied;
  try {
    const { id, appointmentId, stayId } = numericQuery(request, 'id', 'appointmentId', 'stayId');
    if (Number(Boolean(id)) + Number(Boolean(appointmentId)) + Number(Boolean(stayId)) > 1) {
      return NextResponse.json({ error: 'Choose one case or encounter.' }, { status: 400 });
    }
    const encounter = appointmentId ? { appointmentId } : stayId ? { careStayId: stayId } : undefined;
    return NextResponse.json(await readTheatre(user, id, encounter, new URL(request.url).searchParams.has('history')), privateResponse);
  } catch (error) { return outpatientErrorResponse(error); }
}

export async function POST(request: Request) {
  const { denied, user } = await authorizeRoleApi(...theatreRoles);
  if (denied) return denied;
  const parsed = theatreChange.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Enter valid theatre details and complete all required fields.' }, { status: 400 });
  try { return NextResponse.json(await writeTheatre(user, parsed.data), { ...privateResponse, status: 201 }); }
  catch (error) { return outpatientErrorResponse(error); }
}

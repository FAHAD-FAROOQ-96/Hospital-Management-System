import { NextResponse } from 'next/server';
import prisma from '@/lib/dbConnect';
import { authorizeRoleApi } from '@/lib/server-auth';
import { activeCare, careManagers, careOverview, careRoles, doctorScope, intakeSchema, openCareStay } from '@/lib/care';
import { outpatientErrorResponse } from '@/lib/outpatient-errors';

export async function GET(request: Request) {
  const { denied, user } = await authorizeRoleApi(...careRoles);
  if (denied) return denied;
  const closed = new URL(request.url).searchParams.get('closed') === '1';
  const [stays, doctors, wards] = await Promise.all([
    prisma.careStay.findMany({ where: { ...doctorScope(user), status: closed ? { notIn: activeCare } : { in: activeCare } },
      include: { ...careOverview, events: { where: { kind: 'TRIAGE' }, select: { data: true }, orderBy: { id: 'desc' }, take: 1 } },
      orderBy: { id: closed ? 'desc' : 'asc' }, take: closed ? 100 : undefined }),
    prisma.doctor.findMany({ where: { user: { role: 'DOCTOR', status: 'ACTIVE', OR: [{ banned: false }, { banned: null }] } }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    prisma.careWard.findMany({ include: { beds: { include: { occupancy: { select: { bedId: true } } }, orderBy: { label: 'asc' } } }, orderBy: { name: 'asc' } }),
  ]);
  return NextResponse.json({ doctors, wards, stays: stays.map(stay => ({
    id: stay.id, source: stay.source, status: stay.status, arrivedAt: stay.arrivedAt, patient: stay.patient, doctor: stay.doctor,
    occupancy: stay.occupancy, priority: stay.events[0]?.data ? JSON.parse(stay.events[0].data).priority : null,
  })) });
}

export async function POST(request: Request) {
  const { denied, user } = await authorizeRoleApi(...careManagers, 'RECEPTIONIST', 'NURSE');
  if (denied) return denied;
  const input = intakeSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: 'Select a registered patient and enter the reason for arrival.' }, { status: 400 });
  try { return NextResponse.json(await openCareStay(user, input.data), { status: 201 }); }
  catch (error) { return outpatientErrorResponse(error); }
}

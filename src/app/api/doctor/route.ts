import { NextResponse } from 'next/server';
import { assertPermissionApi } from '@/lib/server-auth';
import { P } from '@/lib/permissions';
import prisma from '../../../lib/dbConnect';

export async function GET() {
  const denied = await assertPermissionApi(P.doctor.list);
  if (denied) return denied;

  try {
    const doctors = await prisma.doctor.findMany({
      select: { id: true, name: true, specialization: true, qualification: true },
      orderBy: { id: 'asc' },
    });
    return NextResponse.json(doctors, { status: 200 });
  } catch {
    return NextResponse.json({ error: 'Failed to fetch doctors' }, { status: 500 });
  }
}

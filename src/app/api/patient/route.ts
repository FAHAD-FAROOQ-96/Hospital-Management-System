import { NextResponse } from 'next/server';
import { authorizeRoleApi } from '@/lib/server-auth';
import { labReaderRoles, patientReadScope } from '@/lib/record-access';
import prisma from '../../../lib/dbConnect';

export async function GET() {
  const { denied, user } = await authorizeRoleApi(...labReaderRoles, 'RECEPTIONIST');
  if (denied) return denied;

  try {
    const patients = await prisma.patient.findMany({
      where: patientReadScope(user),
      select: { id: true },
      orderBy: { id: 'asc' },
    });
    return NextResponse.json(patients, { status: 200 });
  } catch {
    return NextResponse.json({ error: 'Failed to fetch patients' }, { status: 500 });
  }
}

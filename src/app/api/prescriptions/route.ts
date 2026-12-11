import { NextResponse } from 'next/server';
import { authorizeRoleApi } from '@/lib/server-auth';
import { prescriptionReaderRoles, prescriptionReadScope } from '@/lib/record-access';
import prisma from '../../../lib/dbConnect';

export async function GET() {
  const { denied, user } = await authorizeRoleApi(...prescriptionReaderRoles);
  if (denied) return denied;

  try {
    const prescriptions = await prisma.prescription.findMany({
      where: prescriptionReadScope(user),
      select: { id: true, appointmentId: true },
      orderBy: { id: 'asc' },
    });
    return NextResponse.json(prescriptions, { status: 200 });
  } catch {
    return NextResponse.json({ error: 'Failed to fetch prescriptions' }, { status: 500 });
  }
}

import { NextResponse } from 'next/server';
import prisma from '@/lib/dbConnect';
import { requireRoleApi } from '@/lib/server-auth';

const APPOINTMENT_TYPES = [
  'CHECKUP',
  'CONSULTATION',
  'FOLLOW_UP',
  'SESSION',
  'OPERATION',
  'EMERGENCY'
];

// Default fees fallback in PKR
export const DEFAULT_FEES: Record<string, number> = {
  CHECKUP: 500,
  CONSULTATION: 1000,
  FOLLOW_UP: 300,
  SESSION: 1500,
  OPERATION: 10000,
  EMERGENCY: 2000,
};

export async function GET() {
  const denied = await requireRoleApi('ADMIN', 'SUPER_ADMIN');
  if (denied) return denied;

  try {
    const dbSettings = await prisma.appointmentFeeSetting.findMany();
    const settingsMap = new Map(dbSettings.map(s => [s.appointmentType, s.fee]));

    const result = APPOINTMENT_TYPES.map(type => ({
      appointmentType: type,
      fee: settingsMap.get(type) ?? DEFAULT_FEES[type] ?? 500,
    }));

    return NextResponse.json(result);
  } catch (error) {
    console.error('Failed to fetch appointment fees:', error);
    return NextResponse.json({ error: 'Failed to fetch appointment fees' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const denied = await requireRoleApi('ADMIN', 'SUPER_ADMIN');
  if (denied) return denied;

  try {
    const body = await request.json();
    const { appointmentType, fee } = body;

    if (!appointmentType || typeof fee !== 'number' || fee < 0) {
      return NextResponse.json({ error: 'Invalid parameters. Fee must be a positive number.' }, { status: 400 });
    }

    const normalizedType = appointmentType.toUpperCase().replace(' ', '_');
    if (!APPOINTMENT_TYPES.includes(normalizedType)) {
      return NextResponse.json({ error: `Invalid appointment type: ${appointmentType}` }, { status: 400 });
    }

    const updated = await prisma.appointmentFeeSetting.upsert({
      where: { appointmentType: normalizedType },
      update: { fee },
      create: { appointmentType: normalizedType, fee },
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error('Failed to update fee:', error);
    return NextResponse.json({ error: 'Failed to update fee' }, { status: 500 });
  }
}

import { NextResponse } from 'next/server';
import prisma from '@/lib/dbConnect';

const APPOINTMENT_TYPES = [
  'CHECKUP',
  'CONSULTATION',
  'FOLLOW_UP',
  'SESSION',
  'OPERATION',
  'EMERGENCY'
];

export const DEFAULT_FEES: Record<string, number> = {
  CHECKUP: 500,
  CONSULTATION: 1000,
  FOLLOW_UP: 300,
  SESSION: 1500,
  OPERATION: 10000,
  EMERGENCY: 2000,
};

export async function GET() {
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

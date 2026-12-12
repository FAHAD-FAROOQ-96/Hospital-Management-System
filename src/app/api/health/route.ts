import { NextResponse } from 'next/server';
import prisma from '@/lib/dbConnect';

export async function GET() {
  const headers = { 'Cache-Control': 'no-store' };
  try {
    await prisma.$queryRaw`SELECT "id" FROM "Appointment" LIMIT 1`;
    return NextResponse.json({ status: 'ready' }, { headers });
  } catch {
    return NextResponse.json({ status: 'unavailable' }, { status: 503, headers });
  }
}

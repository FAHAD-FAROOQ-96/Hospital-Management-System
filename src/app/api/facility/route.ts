import { NextResponse } from 'next/server';
import { localFacility } from '@/lib/facility-config';

export function GET() {
  return NextResponse.json(localFacility(), { headers: { 'Cache-Control': 'no-store' } });
}

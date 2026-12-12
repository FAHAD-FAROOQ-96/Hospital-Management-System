import { NextResponse } from 'next/server';
import prisma from '@/lib/dbConnect';

export async function GET() {
  const headers = { 'Cache-Control': 'no-store' };
  try {
    await prisma.$queryRaw`SELECT "id" FROM "Appointment" LIMIT 1`;
    const release = process.env.RENDER_GIT_COMMIT;
    return NextResponse.json({ status: 'ready', ...(release && /^[0-9a-f]{40}$/i.test(release) ? { release } : {}) }, { headers });
  } catch {
    return NextResponse.json({ status: 'unavailable' }, { status: 503, headers });
  }
}

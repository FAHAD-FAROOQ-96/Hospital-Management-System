import { NextResponse } from 'next/server';
import { assertPermissionApi } from '@/lib/server-auth';
import { P } from '@/lib/permissions';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function GET(request: Request) {
  const denied = await assertPermissionApi(P.pharmacy.read);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Medicine ID is required' }, { status: 400 });
    }

    const medicine = await prisma.medicine.findUnique({
      where: { id: parseInt(id, 10) },
      select: { stock: true }
    });

    if (!medicine) {
      return NextResponse.json({ error: 'Medicine not found' }, { status: 404 });
    }

    const status = medicine.stock > 0 ? 'AVAILABLE' : 'NOT_AVAILABLE';

    return NextResponse.json({ status });
  } catch (error) {
    console.error('Error checking availability:', error);
    return NextResponse.json(
      { error: 'Internal Server Error' },
      { status: 500 }
    );
  }
}

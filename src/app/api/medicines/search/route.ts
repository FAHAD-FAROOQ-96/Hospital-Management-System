import { NextResponse } from 'next/server';
import { assertPermissionApi } from '@/lib/server-auth';
import { P } from '@/lib/permissions';
import prisma from '../../../../lib/dbConnect';

/**
 * GET /api/medicines/search?q=...
 * Returns all non-deleted medicines matching the query.
 * Status is shown as-is so the doctor can see badges for
 * AVAILABLE / LOW_STOCK / OUT_OF_STOCK / DISCONTINUED.
 * Uses `contains` for case-insensitive matching on SQLite.
 * Max 10 results, ordered alphabetically.
 */
export async function GET(request: Request) {
  const denied = await assertPermissionApi(P.pharmacy.read);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get('q')?.trim() ?? '';

    if (!query) {
      return NextResponse.json({ data: [] });
    }

    const medicines = await prisma.medicine.findMany({
      where: {
        deletedAt: null,
        OR: [
          { medicineName: { contains: query } },
          { genericName:  { contains: query } },
        ],
      },
      select: {
        id:           true,
        medicineName: true,
        genericName:  true,
        strength:     true,
        dosageForm:   true,
        stock:        true,
        minimumStock: true,
        status:       true,
      },
      take: 10,
      orderBy: { medicineName: 'asc' },
    });

    return NextResponse.json({ data: medicines });
  } catch (error) {
    console.error('[GET /api/medicines/search] Error:', error);
    return NextResponse.json({ error: 'Failed to search medicines' }, { status: 500 });
  }
}

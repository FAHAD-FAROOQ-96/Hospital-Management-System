import { NextResponse } from 'next/server';
import prisma from '../../../../lib/dbConnect';
import { requireRoleApi } from '@/lib/server-auth';
import { labReaderRoles } from '@/lib/record-access';

/**
 * GET /api/tests/search?q=...
 * Returns all non-deleted tests matching the query.
 * Uses `contains` for case-insensitive matching on SQLite.
 * Max 10 results, ordered alphabetically.
 */
export async function GET(request: Request) {
  const denied = await requireRoleApi(...labReaderRoles);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get('q')?.trim() ?? '';


    if (!query) {
      return NextResponse.json({ data: [] });
    }

    const tests = await prisma.test.findMany({
      where: {
        deletedAt: null,
        OR: [
          { testName: { contains: query } },
          { category: { contains: query } },
        ],
      },
      select: {
        id:       true,
        testName: true,
        category: true,
        price:    true,
        status:   true,
      },
      take: 10,
      orderBy: { testName: 'asc' },
    });

    return NextResponse.json({ data: tests });
  } catch (error) {
    console.error('[GET /api/tests/search] Error:', error);
    return NextResponse.json({ error: 'Failed to search tests' }, { status: 500 });
  }
}

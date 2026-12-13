import { type Prisma, TestStatus } from '@prisma/client';
import { errorMessage } from '@/lib/error-message';
import prisma from '../../../lib/dbConnect';
import type { CreateTestInput, UpdateTestInput } from './test.schema';

// ---------------------------------------------------------------------------
// List tests (paginated, searchable, filterable, sortable)
// ---------------------------------------------------------------------------
export interface GetTestsParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  category?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export const getAllTests = async (params: GetTestsParams = {}) => {
  const {
    page = 1,
    limit = 10,
    search = '',
    status = '',
    category = '',
    sortBy = 'updatedAt',
    sortOrder = 'desc',
  } = params;

  const skip = (page - 1) * limit;

  const allowedSorts: Record<string, string> = {
    id:        'id',
    testName:  'testName',
    category:  'category',
    price:     'price',
    status:    'status',
    updatedAt: 'updatedAt',
    createdAt: 'createdAt',
  };
  const orderField = allowedSorts[sortBy] ?? 'updatedAt';

  const where: Prisma.TestWhereInput = {
    deletedAt: null,
  };

  if (search) {
    where.OR = [
      { testName: { contains: search } },
      { category: { contains: search } },
    ];
  }

  if (status && status !== 'ALL') {
    const filterStatus = Object.values(TestStatus).find(value => value === status);
    if (!filterStatus) throw new Error('Invalid test status.');
    where.status = filterStatus;
  }

  if (category && category !== 'ALL') {
    where.category = { contains: category };
  }

  try {
    const [tests, total] = await prisma.$transaction([
      prisma.test.findMany({
        where,
        orderBy: { [orderField]: sortOrder },
        skip,
        take: limit,
      }),
      prisma.test.count({ where }),
    ]);

    return {
      data: tests,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  } catch (error) {
    console.error('[TestService] getAllTests error:', error);
    throw new Error('Failed to fetch tests');
  }
};

// ---------------------------------------------------------------------------
// Get single test
// ---------------------------------------------------------------------------
export const getTestById = async (id: number) => {
  try {
    const test = await prisma.test.findFirst({
      where: { id, deletedAt: null },
    });
    return test;
  } catch (error) {
    console.error(`[TestService] getTestById(${id}) error:`, error);
    throw new Error('Failed to fetch test');
  }
};

// ---------------------------------------------------------------------------
// Create test
// ---------------------------------------------------------------------------
export const createTest = async (data: CreateTestInput) => {
  const { testName, category, price, description, status = 'AVAILABLE' } = data;

  try {
    const test = await prisma.test.create({
      data: {
        testName,
        category,
        price: price ?? null,
        description: description ?? null,
        status,
      },
    });
    console.info(`[TestService] Created test id=${test.id}`);
    return test;
  } catch (error) {
    console.error('[TestService] createTest error:', error);
    throw new Error('Failed to create test');
  }
};

// ---------------------------------------------------------------------------
// Update test
// ---------------------------------------------------------------------------
export const updateTest = async (id: number, data: UpdateTestInput) => {
  try {
    const existing = await prisma.test.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new Error('Test not found');

    const test = await prisma.test.update({
      where: { id },
      data: {
        ...(data.testName    !== undefined && { testName:    data.testName }),
        ...(data.category    !== undefined && { category:    data.category }),
        ...(data.price       !== undefined && { price:       data.price }),
        ...(data.description !== undefined && { description: data.description }),
        ...(data.status      !== undefined && { status:      data.status }),
      },
    });
    console.info(`[TestService] Updated test id=${id}`);
    return test;
  } catch (error) {
    console.error(`[TestService] updateTest(${id}) error:`, error);
    throw new Error(errorMessage(error, 'Failed to update test'));
  }
};

// ---------------------------------------------------------------------------
// Soft delete
// ---------------------------------------------------------------------------
export const deleteTest = async (id: number) => {
  try {
    const existing = await prisma.test.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new Error('Test not found');

    const test = await prisma.test.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    console.info(`[TestService] Soft-deleted test id=${id}`);
    return test;
  } catch (error) {
    console.error(`[TestService] deleteTest(${id}) error:`, error);
    throw new Error(errorMessage(error, 'Failed to delete test'));
  }
};

// ---------------------------------------------------------------------------
// Get all distinct categories (for filter dropdowns)
// ---------------------------------------------------------------------------
export const getTestCategories = async (): Promise<string[]> => {
  try {
    const results = await prisma.test.findMany({
      where: { deletedAt: null },
      select: { category: true },
      distinct: ['category'],
      orderBy: { category: 'asc' },
    });
    return results.map((r) => r.category);
  } catch (error) {
    console.error('[TestService] getTestCategories error:', error);
    return [];
  }
};

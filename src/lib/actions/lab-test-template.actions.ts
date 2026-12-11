'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import prisma from '@/lib/dbConnect';
import { auth } from '@/lib/auth'; // Assumes Better Auth server instance
import { requireAdminOrSuperAdmin } from '@/lib/server-auth';

async function requireLabAccess() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) throw new Error('Unauthorized.');
  return session;
}

export async function getLaboratoryTests() {
  await requireLabAccess();
  const tests = await prisma.laboratoryTest.findMany({
    include: {
      parameters: { orderBy: { displayOrder: 'asc' } },
      discountRules: { orderBy: { percent: 'asc' } },
    },
    orderBy: { createdAt: 'desc' },
  });
  return tests;
}

export async function getLaboratoryTestById(id: string) {
  await requireLabAccess();
  const test = await prisma.laboratoryTest.findUnique({
    where: { id },
    include: { 
      parameters: { orderBy: { displayOrder: 'asc' } },
      discountRules: { orderBy: { percent: 'asc' } },
    },
  });
  if (!test) throw new Error('Test not found.');
  return test;
}

interface CreateTestInput {
  name: string;
  code: string;
  category?: string;
  sampleType?: string;
  description?: string;
  basePrice?: number;
  allowDiscount?: boolean;
  parameters: {
    name: string;
    unit?: string;
    referenceRange?: string;
    refLow?: number;
    refHigh?: number;
    resultType: 'NUMBER' | 'TEXT' | 'POSITIVE_NEGATIVE' | 'DROPDOWN';
    options?: string;
    required: boolean;
    displayOrder: number;
  }[];
  discountRules?: {
    percent: number;
    instruction: string;
  }[];
}

export async function createLaboratoryTest(input: CreateTestInput) {
  await requireAdminOrSuperAdmin();

  if (!input.name.trim()) throw new Error('Test name is required.');
  if (!input.code.trim()) throw new Error('Test code is required.');
  if (input.parameters.length === 0) throw new Error('Add at least one parameter.');

  const existing = await prisma.laboratoryTest.findUnique({ where: { code: input.code } });
  if (existing) throw new Error(`Test code "${input.code}" is already in use.`);

  const created = await prisma.laboratoryTest.create({
    data: {
      name: input.name,
      code: input.code,
      category: input.category || null,
      sampleType: input.sampleType || null,
      description: input.description || null,
      basePrice: input.basePrice ?? null,
      allowDiscount: input.allowDiscount ?? true,
      status: 'ACTIVE',
      catalogItem: { create: { testName: input.name, category: input.category || 'Laboratory', price: input.basePrice ?? null } },
      parameters: { create: input.parameters },
      discountRules: input.discountRules ? { create: input.discountRules } : undefined,
    },
    include: { parameters: true, discountRules: true },
  });

  revalidatePath('/lab/tests');
  return created;
}

interface UpdateTestInput {
  name?: string;
  category?: string;
  sampleType?: string;
  description?: string;
  basePrice?: number;
  allowDiscount?: boolean;
}

export async function updateLaboratoryTest(id: string, input: UpdateTestInput) {
  await requireAdminOrSuperAdmin();
  const updated = await prisma.$transaction(async tx => {
    const test = await tx.laboratoryTest.update({ where: { id }, data: input });
    const data = { testName: test.name, category: test.category || 'Laboratory', price: test.basePrice };
    await tx.test.upsert({ where: { laboratoryTestId: id }, create: { ...data, laboratoryTestId: id, status: test.status === 'ACTIVE' ? 'AVAILABLE' : 'NOT_AVAILABLE' }, update: data });
    return test;
  });
  revalidatePath('/lab/tests');
  return updated;
}

export async function setTestDiscountRules(laboratoryTestId: string, discountRules: { percent: number; instruction: string }[]) {
  await requireAdminOrSuperAdmin();
  await prisma.$transaction([
    prisma.testDiscountRule.deleteMany({ where: { laboratoryTestId } }),
    prisma.testDiscountRule.createMany({
      data: discountRules.map(r => ({ laboratoryTestId, percent: r.percent, instruction: r.instruction }))
    })
  ]);
  revalidatePath('/lab/tests');
}

export async function toggleLaboratoryTestStatus(id: string) {
  await requireAdminOrSuperAdmin();
  const test = await prisma.laboratoryTest.findUnique({ where: { id } });
  if (!test) throw new Error('Test not found.');
  const [updated] = await prisma.$transaction([
    prisma.laboratoryTest.update({ where: { id }, data: { status: test.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' } }),
    prisma.test.updateMany({ where: { laboratoryTestId: id }, data: { status: test.status === 'ACTIVE' ? 'NOT_AVAILABLE' : 'AVAILABLE' } }),
  ]);
  revalidatePath('/lab/tests');
  return updated;
}

export async function deleteLaboratoryTest(id: string) {
  await requireAdminOrSuperAdmin();
  const requestCount = await prisma.labTestRequest.count({ where: { laboratoryTestId: id } });
  if (requestCount > 0) {
    throw new Error('Cannot delete: this test has existing patient requests. Deactivate it instead.');
  }
  await prisma.$transaction([
    prisma.test.updateMany({ where: { laboratoryTestId: id }, data: { deletedAt: new Date(), status: 'NOT_AVAILABLE' } }),
    prisma.laboratoryTest.delete({ where: { id } }),
  ]);
  revalidatePath('/lab/tests');
}


interface ParameterInput {
  name: string;
  unit?: string;
  referenceRange?: string;
  refLow?: number;
  refHigh?: number;
  resultType: 'NUMBER' | 'TEXT' | 'POSITIVE_NEGATIVE' | 'DROPDOWN';
  options?: string;
  required: boolean;
  displayOrder: number;
}

export async function addTestParameter(laboratoryTestId: string, input: ParameterInput) {
  await requireAdminOrSuperAdmin();
  if (!input.name.trim()) throw new Error('Parameter name is required.');
  const created = await prisma.testParameter.create({ data: { laboratoryTestId, ...input } });
  revalidatePath('/lab/tests');
  return created;
}

export async function updateTestParameter(parameterId: string, input: ParameterInput) {
  await requireAdminOrSuperAdmin();
  if (!input.name.trim()) throw new Error('Parameter name is required.');
  const updated = await prisma.testParameter.update({ where: { id: parameterId }, data: input });
  revalidatePath('/lab/tests');
  return updated;
}

export async function deleteTestParameter(parameterId: string) {
  await requireAdminOrSuperAdmin();

  const resultCount = await prisma.testResultValue.count({ where: { parameterId } });
  if (resultCount > 0) {
    throw new Error(
      'This parameter already has patient results recorded against it. Deactivate the test instead of deleting the parameter.',
    );
  }

  await prisma.testParameter.delete({ where: { id: parameterId } });
  revalidatePath('/lab/tests');
}


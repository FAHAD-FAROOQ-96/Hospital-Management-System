import { z } from 'zod';

const TestStatusEnum = z.enum(['AVAILABLE', 'NOT_AVAILABLE']);

export const createTestSchema = z.object({
  testName:    z.string().min(1, 'Test name is required').max(200),
  category:    z.string().min(1, 'Category is required').max(100),
  price:       z.number().min(0, 'Price must be >= 0').optional().nullable(),
  description: z.string().max(1000).optional().nullable(),
  status:      TestStatusEnum.optional().default('AVAILABLE'),
});

export const updateTestSchema = createTestSchema.partial();

export type CreateTestInput = z.infer<typeof createTestSchema>;
export type UpdateTestInput = z.infer<typeof updateTestSchema>;

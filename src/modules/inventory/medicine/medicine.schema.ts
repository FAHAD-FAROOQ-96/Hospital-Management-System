import { z } from 'zod';

const MedicineStatusEnum = z.enum(['AVAILABLE', 'LOW_STOCK', 'OUT_OF_STOCK', 'DISCONTINUED']);

export const createMedicineSchema = z.object({
  medicineName: z.string().min(1, 'Medicine name is required').max(200),
  genericName:  z.string().max(200).optional().nullable(),
  strength:     z.string().min(1, 'Strength is required').max(100),
  dosageForm:   z.string().min(1, 'Dosage form is required').max(100),
  manufacturer: z.string().max(200).optional().nullable(),
  description:  z.string().max(1000).optional().nullable(),
  stock:        z.number().int().min(0, 'Stock must be >= 0'),
  minimumStock: z.number().int().min(0, 'Minimum stock must be >= 0').default(10),
  status:       MedicineStatusEnum.optional(),
});

export const updateMedicineSchema = createMedicineSchema.partial();

export const restockMedicineSchema = z.object({
  quantity: z.number().int().min(1, 'Restock quantity must be at least 1'),
});

export const setMedicineStatusSchema = z.object({
  status: MedicineStatusEnum,
});

export type CreateMedicineInput = z.infer<typeof createMedicineSchema>;
export type UpdateMedicineInput = z.infer<typeof updateMedicineSchema>;
export type RestockMedicineInput = z.infer<typeof restockMedicineSchema>;
export type SetMedicineStatusInput = z.infer<typeof setMedicineStatusSchema>;

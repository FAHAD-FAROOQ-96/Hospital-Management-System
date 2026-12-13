import { type Prisma, MedicineStatus } from '@prisma/client';
import { errorMessage } from '@/lib/error-message';
import prisma from '../../../lib/dbConnect';
import type { CreateMedicineInput, UpdateMedicineInput } from './medicine.schema';

// ---------------------------------------------------------------------------
// Status computation helper
// ---------------------------------------------------------------------------
export function computeMedicineStatus(stock: number, minimumStock: number): MedicineStatus {
  if (stock === 0) return MedicineStatus.OUT_OF_STOCK;
  if (stock <= minimumStock) return MedicineStatus.LOW_STOCK;
  return MedicineStatus.AVAILABLE;
}

// ---------------------------------------------------------------------------
// List medicines (paginated, searchable, filterable, sortable)
// ---------------------------------------------------------------------------
export interface GetMedicinesParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export const getAllMedicines = async (params: GetMedicinesParams = {}) => {
  const {
    page = 1,
    limit = 10,
    search = '',
    status = '',
    sortBy = 'updatedAt',
    sortOrder = 'desc',
  } = params;

  const skip = (page - 1) * limit;

  const allowedSorts: Record<string, string> = {
    id: 'id',
    medicineName: 'medicineName',
    genericName: 'genericName',
    strength: 'strength',
    dosageForm: 'dosageForm',
    manufacturer: 'manufacturer',
    stock: 'stock',
    minimumStock: 'minimumStock',
    status: 'status',
    updatedAt: 'updatedAt',
    createdAt: 'createdAt',
  };
  const orderField = allowedSorts[sortBy] ?? 'updatedAt';

  const where: Prisma.MedicineWhereInput = {
    deletedAt: null, // exclude soft-deleted
  };

  if (search) {
    where.OR = [
      { medicineName: { contains: search } },
      { genericName:  { contains: search } },
      { manufacturer: { contains: search } },
    ];
  }

  if (status && status !== 'ALL') {
    const filterStatus = Object.values(MedicineStatus).find(value => value === status);
    if (!filterStatus) throw new Error('Invalid medicine status.');
    where.status = filterStatus;
  }

  try {
    const [medicines, total] = await prisma.$transaction([
      prisma.medicine.findMany({
        where,
        orderBy: { [orderField]: sortOrder },
        skip,
        take: limit,
      }),
      prisma.medicine.count({ where }),
    ]);

    return {
      data: medicines,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  } catch (error) {
    console.error('[MedicineService] getAllMedicines error:', error);
    throw new Error('Failed to fetch medicines');
  }
};

// ---------------------------------------------------------------------------
// Get single medicine by ID (excluding soft-deleted)
// ---------------------------------------------------------------------------
export const getMedicineById = async (id: number) => {
  try {
    const medicine = await prisma.medicine.findFirst({
      where: { id, deletedAt: null },
    });
    return medicine;
  } catch (error) {
    console.error(`[MedicineService] getMedicineById(${id}) error:`, error);
    throw new Error('Failed to fetch medicine');
  }
};

// ---------------------------------------------------------------------------
// Create medicine
// ---------------------------------------------------------------------------
export const createMedicine = async (data: CreateMedicineInput, actorId?: string) => {
  const {
    medicineName, genericName, strength, dosageForm,
    manufacturer, description, stock = 0, minimumStock = 10, status,
  } = data;

  // Auto-compute status unless manually overriding to DISCONTINUED
  const computedStatus: MedicineStatus = (status === 'DISCONTINUED')
    ? MedicineStatus.DISCONTINUED
    : computeMedicineStatus(stock, minimumStock);

  try {
    const medicine = await prisma.medicine.create({
      data: {
        medicineName,
        genericName: genericName ?? null,
        strength,
        dosageForm,
        manufacturer: manufacturer ?? null,
        description:  description ?? null,
        stock,
        minimumStock,
        status: computedStatus,
        movements: { create: { kind: 'OPENING', quantityDelta: stock, balanceAfter: stock, actorId } },
      },
    });
    console.info(`[MedicineService] Created medicine id=${medicine.id} status=${medicine.status}`);
    return medicine;
  } catch (error) {
    console.error('[MedicineService] createMedicine error:', error);
    throw new Error('Failed to create medicine');
  }
};

// ---------------------------------------------------------------------------
// Update medicine
// ---------------------------------------------------------------------------
export const updateMedicine = async (id: number, data: UpdateMedicineInput, actorId?: string) => {
  try {
    return await prisma.$transaction(async tx => {
    const existing = await tx.medicine.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new Error('Medicine not found');

    const stock        = data.stock        ?? existing.stock;
    const minimumStock = data.minimumStock ?? existing.minimumStock;
    if (stock < existing.stock) {
      const { _sum } = await tx.medicineBatch.aggregate({ where: { medicineId: id }, _sum: { onHand: true, quarantined: true } });
      if (stock < (_sum.onHand ?? 0) + (_sum.quarantined ?? 0)) {
        throw new Error('Adjust tracked stock through the pharmacy batch ledger.');
      }
    }

    // Preserve DISCONTINUED if not explicitly changing status
    let newStatus: MedicineStatus;
    if (data.status === 'DISCONTINUED') {
      newStatus = MedicineStatus.DISCONTINUED;
    } else if (existing.status === MedicineStatus.DISCONTINUED && data.status === undefined) {
      newStatus = MedicineStatus.DISCONTINUED;
    } else {
      newStatus = computeMedicineStatus(stock, minimumStock);
    }

    const medicine = await tx.medicine.update({
      where: { id },
      data: {
        ...(data.medicineName !== undefined && { medicineName: data.medicineName }),
        ...(data.genericName  !== undefined && { genericName:  data.genericName }),
        ...(data.strength     !== undefined && { strength:     data.strength }),
        ...(data.dosageForm   !== undefined && { dosageForm:   data.dosageForm }),
        ...(data.manufacturer !== undefined && { manufacturer: data.manufacturer }),
        ...(data.description  !== undefined && { description:  data.description }),
        stock,
        minimumStock,
        status: newStatus,
        ...(stock !== existing.stock && { movements: { create: { kind: 'ADJUSTMENT', quantityDelta: stock - existing.stock, balanceAfter: stock, actorId } } }),
      },
    });
    console.info(`[MedicineService] Updated medicine id=${id} status=${medicine.status}`);
    return medicine;
    });
  } catch (error) {
    console.error(`[MedicineService] updateMedicine(${id}) error:`, error);
    throw new Error(errorMessage(error, 'Failed to update medicine'));
  }
};

// ---------------------------------------------------------------------------
// Soft delete
// ---------------------------------------------------------------------------
export const deleteMedicine = async (id: number) => {
  try {
    const existing = await prisma.medicine.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new Error('Medicine not found');

    const medicine = await prisma.medicine.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    console.info(`[MedicineService] Soft-deleted medicine id=${id}`);
    return medicine;
  } catch (error) {
    console.error(`[MedicineService] deleteMedicine(${id}) error:`, error);
    throw new Error(errorMessage(error, 'Failed to delete medicine'));
  }
};

// ---------------------------------------------------------------------------
// Restock (add quantity)
// ---------------------------------------------------------------------------
export const restockMedicine = async (id: number, quantity: number, actorId?: string) => {
  try {
    return await prisma.$transaction(async tx => {
    const existing = await tx.medicine.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new Error('Medicine not found');

    const newStock = existing.stock + quantity;

    // Re-compute status but preserve DISCONTINUED
    const newStatus: MedicineStatus = existing.status === MedicineStatus.DISCONTINUED
      ? MedicineStatus.DISCONTINUED
      : computeMedicineStatus(newStock, existing.minimumStock);

    const medicine = await tx.medicine.update({
      where: { id },
      data: { stock: newStock, status: newStatus, movements: { create: { kind: 'RESTOCK', quantityDelta: quantity, balanceAfter: newStock, actorId } } },
    });
    console.info(`[MedicineService] Restocked medicine id=${id} +${quantity} => stock=${newStock} status=${newStatus}`);
    return medicine;
    });
  } catch (error) {
    console.error(`[MedicineService] restockMedicine(${id}) error:`, error);
    throw new Error(errorMessage(error, 'Failed to restock medicine'));
  }
};

// ---------------------------------------------------------------------------
// Manually set status
// ---------------------------------------------------------------------------
export const setMedicineStatus = async (id: number, status: MedicineStatus) => {
  try {
    const existing = await prisma.medicine.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new Error('Medicine not found');

    // If setting AVAILABLE but stock is 0, reject
    if (status === MedicineStatus.AVAILABLE && existing.stock === 0) {
      throw new Error('Cannot mark as AVAILABLE when stock is 0. Restock first.');
    }

    const medicine = await prisma.medicine.update({
      where: { id },
      data: { status },
    });
    console.info(`[MedicineService] Status set medicine id=${id} => ${status}`);
    return medicine;
  } catch (error) {
    console.error(`[MedicineService] setMedicineStatus(${id}) error:`, error);
    throw new Error(errorMessage(error, 'Failed to set medicine status'));
  }
};

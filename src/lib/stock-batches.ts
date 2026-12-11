import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import prisma from '@/lib/dbConnect';
import { hospitalDate } from '@/modules/appointment/calendar';
import { OutpatientError } from '@/lib/outpatient-errors';
import { computeMedicineStatus } from '@/modules/inventory/medicine/medicine.service';

const id = z.int().positive();
const operation = z.object({ quantity: id.max(100000), requestKey: z.uuid() });
export const batchIdentity = z.object({
  lot: z.string().trim().toUpperCase().regex(/^[A-Z0-9][-A-Z0-9 ._/]{0,79}$/),
  expiresOn: z.iso.date(),
});
export const batchChange = z.discriminatedUnion('action', [
  operation.extend({ action: z.literal('receive'), medicineId: id, ...batchIdentity.shape }),
  operation.extend({ action: z.literal('verify'), medicineId: id, ...batchIdentity.shape }),
  operation.extend({ action: z.literal('dispose'), batchId: id, bucket: z.enum(['ON_HAND', 'QUARANTINE']), reason: z.string().trim().min(1).max(1000) }),
]);

export const batchDisplay = { id: true, lot: true, expiresOn: true, onHand: true, quarantined: true } satisfies Prisma.MedicineBatchSelect;
export const allocationDisplay = { orderBy: { id: 'asc' }, select: { batchId: true, quantityDelta: true, bucket: true,
  batch: { select: { lot: true, expiresOn: true } } } } satisfies Prisma.StockMovement$batchAllocationsArgs;

export function stockBreakdown(stock: number, batches: { expiresOn: string; onHand: number; quarantined: number }[], today: string) {
  const available = batches.reduce((sum, batch) => sum + (batch.expiresOn >= today ? batch.onHand : 0), 0);
  const expired = batches.reduce((sum, batch) => sum + (batch.expiresOn < today ? batch.onHand : 0), 0);
  const quarantined = batches.reduce((sum, batch) => sum + batch.quarantined, 0);
  return { available, expired, quarantined, unverified: stock - available - expired - quarantined };
}

export async function reserveBatches(tx: Prisma.TransactionClient, medicineId: number, quantity: number) {
  const batches = await tx.medicineBatch.findMany({ where: { medicineId, expiresOn: { gte: hospitalDate() }, onHand: { gt: 0 } },
    orderBy: [{ expiresOn: 'asc' }, { id: 'asc' }], select: { id: true, onHand: true } });
  if (batches.reduce((sum, batch) => sum + batch.onHand, 0) < quantity) {
    throw new OutpatientError('Insufficient verified, unexpired batch stock.');
  }
  const allocations = [];
  let remaining = quantity;
  for (const batch of batches) {
    if (!remaining) break;
    const used = Math.min(batch.onHand, remaining);
    remaining -= used;
    await tx.medicineBatch.update({ where: { id: batch.id }, data: { onHand: { decrement: used } } });
    allocations.push({ batchId: batch.id, quantityDelta: -used, bucket: 'ON_HAND' });
  }
  return allocations;
}

export async function receiveBatch(tx: Prisma.TransactionClient, medicineId: number, lot: string, expiresOn: string, quantity: number) {
  if (expiresOn < hospitalDate()) throw new OutpatientError('The batch expiry date has passed.', 400);
  const batch = await tx.medicineBatch.findUnique({ where: { medicineId_lot: { medicineId, lot } }, select: { id: true, expiresOn: true } });
  if (batch && batch.expiresOn !== expiresOn) throw new OutpatientError('This lot already has a different expiry date.');
  return batch ? tx.medicineBatch.update({ where: { id: batch.id }, data: { onHand: { increment: quantity } }, select: { id: true } }) :
    tx.medicineBatch.create({ data: { medicineId, lot, expiresOn, onHand: quantity }, select: { id: true } });
}

export async function writeBatch(actorId: string, input: z.infer<typeof batchChange>) {
  return prisma.$transaction(async tx => {
    const disposing = input.action === 'dispose';
    const kind = input.action === 'receive' ? 'BATCH_RECEIPT' : disposing ? 'BATCH_DISPOSAL' : 'BATCH_VERIFICATION';
    const quantityDelta = input.action === 'verify' ? 0 : input.quantity * (disposing ? -1 : 1);
    const existing = await tx.stockMovement.findUnique({ where: { requestKey: input.requestKey },
      include: { batchAllocations: { include: { batch: true } } } });
    if (existing) {
      const allocation = existing.batchAllocations[0];
      if (!allocation || existing.actorId !== actorId || existing.kind !== kind || Math.abs(allocation.quantityDelta) !== input.quantity ||
        (disposing ? allocation.batchId !== input.batchId || allocation.bucket !== input.bucket || allocation.reason !== input.reason :
          existing.medicineId !== input.medicineId || allocation.batch.lot !== input.lot || allocation.batch.expiresOn !== input.expiresOn)) {
        throw new OutpatientError('This stock request key has already been used.');
      }
      return { id: existing.id };
    }
    const batch = disposing ? await tx.medicineBatch.findUnique({ where: { id: input.batchId } }) : null;
    const medicineId = disposing ? batch?.medicineId : input.medicineId;
    const medicine = medicineId ? await tx.medicine.findUnique({ where: { id: medicineId }, include: { batches: { select: batchDisplay } } }) : null;
    if (!medicine || (!disposing && medicine.deletedAt)) throw new OutpatientError('Batch or medicine not found.', 404);
    const balanceAfter = medicine.stock + quantityDelta;
    if (balanceAfter < 0 || balanceAfter > 2147483647) throw new OutpatientError('The operation would put total stock out of range.');
    let batchId: number;
    if (disposing && batch) {
      const field = input.bucket === 'QUARANTINE' ? 'quarantined' : 'onHand';
      if (batch[field] < input.quantity) throw new OutpatientError('Disposal exceeds the stock in this batch.');
      await tx.medicineBatch.update({ where: { id: batch.id }, data: { [field]: { decrement: input.quantity } } });
      batchId = batch.id;
    } else if (!disposing) {
      if (input.action === 'verify' && stockBreakdown(medicine.stock, medicine.batches, hospitalDate()).unverified < input.quantity) {
        throw new OutpatientError('Quantity exceeds the unverified stock.');
      }
      batchId = (await receiveBatch(tx, medicine.id, input.lot, input.expiresOn, input.quantity)).id;
    } else throw new OutpatientError('Batch not found.', 404);
    await tx.medicine.update({ where: { id: medicine.id }, data: { stock: balanceAfter,
      status: medicine.status === 'DISCONTINUED' ? medicine.status : computeMedicineStatus(balanceAfter, medicine.minimumStock) } });
    return tx.stockMovement.create({ data: { medicineId: medicine.id, kind, quantityDelta, balanceAfter, actorId, requestKey: input.requestKey,
      batchAllocations: { create: { batchId, quantityDelta: disposing ? -input.quantity : input.quantity,
        bucket: disposing ? input.bucket : 'ON_HAND', reason: disposing ? input.reason : null } } }, select: { id: true } });
  });
}

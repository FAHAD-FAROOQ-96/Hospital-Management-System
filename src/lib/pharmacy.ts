import { z } from 'zod';
import prisma from '@/lib/dbConnect';
import { OutpatientError } from '@/lib/outpatient-errors';
import { computeMedicineStatus } from '@/modules/inventory/medicine/medicine.service';

export const pharmacyRoles = ['ADMIN', 'SUPER_ADMIN', 'PHARMACIST'] as const;
const movement = z.object({ quantity: z.number().int().positive().max(100000), requestKey: z.uuid() });
export const pharmacyAction = z.discriminatedUnion('action', [
  movement.extend({ action: z.literal('dispense'), lineId: z.number().int().positive() }),
  movement.extend({ action: z.literal('return'), movementId: z.number().int().positive() }),
]);

export async function recordDispense(actorId: string, input: z.infer<typeof pharmacyAction>) {
  const returning = input.action === 'return';
  const kind = returning ? 'RETURN' : 'DISPENSE';
  const quantityDelta = input.quantity * (returning ? 1 : -1);
  return prisma.$transaction(async tx => {
    const previous = await tx.stockMovement.findUnique({ where: { requestKey: input.requestKey } });
    if (previous) {
      if (previous.actorId !== actorId || previous.kind !== kind || previous.quantityDelta !== quantityDelta ||
        (returning ? previous.returnOfId !== input.movementId : previous.prescriptionMedicineId !== input.lineId)) throw new OutpatientError('This request key was already used.');
      return previous;
    }
    const source = returning ? await tx.stockMovement.findUnique({ where: { id: input.movementId }, include: { returns: true } }) : null;
    if (returning) {
      if (!source || source.kind !== 'DISPENSE') throw new OutpatientError('Dispense record not found.', 404);
      const available = -source.quantityDelta - source.returns.reduce((total, item) => total + item.quantityDelta, 0);
      if (input.quantity > available) throw new OutpatientError('Return quantity exceeds the quantity dispensed.');
      if (await tx.invoiceLine.findUnique({ where: { sourceKey: `medicine:${source.id}` } })) throw new OutpatientError('This dispense has been invoiced. Contact the cashier.');
    }
    const lineId = returning ? source?.prescriptionMedicineId : input.lineId;
    if (!lineId) throw new OutpatientError('Prescription item not found.', 404);
    const line = await tx.prescriptionMedicine.findUnique({ where: { id: lineId }, include: {
      medicine: true, movements: true, prescription: { include: { appointment: { select: { status: true } } } },
    } });
    if (!line) throw new OutpatientError('Prescription item not found.', 404);
    const { medicine } = line;
    const price = source?.unitPriceMinor ?? medicine.unitPriceMinor;
    if (!returning) {
      if (line.prescription.appointment.status === 'CANCELLED' || medicine.deletedAt || medicine.status === 'DISCONTINUED') throw new OutpatientError('This medicine cannot be dispensed.');
      if (price === null) throw new OutpatientError('Set a unit price before dispensing.');
      const remaining = line.quantity + line.movements.reduce((total, item) => total + item.quantityDelta, 0);
      if (input.quantity > remaining) throw new OutpatientError('Quantity exceeds the outstanding prescription.');
    }
    const balanceAfter = medicine.stock + quantityDelta;
    if (balanceAfter < 0) throw new OutpatientError('Insufficient stock.');
    await tx.medicine.update({ where: { id: medicine.id }, data: { stock: balanceAfter,
      status: medicine.status === 'DISCONTINUED' ? medicine.status : computeMedicineStatus(balanceAfter, medicine.minimumStock) } });
    return tx.stockMovement.create({ data: { medicineId: medicine.id, prescriptionMedicineId: lineId,
      returnOfId: source?.id, kind, quantityDelta, balanceAfter, unitPriceMinor: price, actorId, requestKey: input.requestKey } });
  });
}

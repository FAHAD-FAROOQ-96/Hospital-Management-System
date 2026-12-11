import { z } from 'zod';
import prisma from '@/lib/dbConnect';
import { OutpatientError } from '@/lib/outpatient-errors';
import { computeMedicineStatus } from '@/modules/inventory/medicine/medicine.service';
import { invoiceLedger } from '@/lib/billing';
import { invoiceTotals } from '@/lib/billing-balances';

export const pharmacyRoles = ['ADMIN', 'SUPER_ADMIN', 'PHARMACIST'] as const;
const movement = z.object({ quantity: z.number().int().positive().max(100000), requestKey: z.uuid() });
export const pharmacyAction = z.discriminatedUnion('action', [
  movement.extend({ action: z.literal('dispense'), lineId: z.number().int().positive() }),
  movement.extend({ action: z.literal('return'), movementId: z.number().int().positive(), reason: z.string().trim().max(1000).optional() }),
]);

export async function recordDispense(actorId: string, input: z.infer<typeof pharmacyAction>) {
  const returning = input.action === 'return';
  const kind = returning ? 'RETURN' : 'DISPENSE';
  const quantityDelta = input.quantity * (returning ? 1 : -1);
  return prisma.$transaction(async tx => {
    const previous = await tx.stockMovement.findUnique({ where: { requestKey: input.requestKey }, include: { invoiceCredit: true } });
    if (previous) {
      if (previous.actorId !== actorId || previous.kind !== kind || previous.quantityDelta !== quantityDelta ||
        (returning ? previous.returnOfId !== input.movementId || (!!previous.invoiceCredit && previous.invoiceCredit.reason !== input.reason) : previous.prescriptionMedicineId !== input.lineId)) throw new OutpatientError('This request key was already used.');
      return previous;
    }
    const source = returning ? await tx.stockMovement.findUnique({ where: { id: input.movementId }, include: { returns: true } }) : null;
    let invoiceLineId: number | undefined;
    if (returning) {
      if (!source || source.kind !== 'DISPENSE') throw new OutpatientError('Dispense record not found.', 404);
      const available = -source.quantityDelta - source.returns.reduce((total, item) => total + item.quantityDelta, 0);
      if (input.quantity > available) throw new OutpatientError('Return quantity exceeds the quantity dispensed.');
      const billed = await tx.invoiceLine.findUnique({ where: { sourceKey: `medicine:${source.id}` }, include: { credits: true, invoice: { include: invoiceLedger } } });
      if (billed) {
        if (!input.reason) throw new OutpatientError('Enter the reason for the invoiced return.', 400);
        if (source.unitPriceMinor === null || source.unitPriceMinor * input.quantity + billed.credits.reduce((sum, credit) => sum + credit.amountMinor, 0) > billed.amountMinor) {
          throw new OutpatientError('The credit would exceed the original invoice line.');
        }
        const payer = billed.invoice.payerClaim;
        if (payer && ['APPROVED', 'SETTLED'].includes(payer.status) && invoiceTotals(billed.invoice).netMinor - source.unitPriceMinor * input.quantity < payer.approvedMinor) {
          throw new OutpatientError('Adjust payer coverage before posting this credit.');
        }
        invoiceLineId = billed.id;
      }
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
    const movement = await tx.stockMovement.create({ data: { medicineId: medicine.id, prescriptionMedicineId: lineId,
      returnOfId: source?.id, kind, quantityDelta, balanceAfter, unitPriceMinor: price, actorId, requestKey: input.requestKey } });
    if (returning && invoiceLineId !== undefined && price !== null && input.reason) {
      const invoiceCredit = await tx.invoiceCredit.create({ data: { invoiceLineId, stockMovementId: movement.id,
        amountMinor: price * input.quantity, reason: input.reason, actorId } });
      return { ...movement, invoiceCredit };
    }
    return movement;
  });
}

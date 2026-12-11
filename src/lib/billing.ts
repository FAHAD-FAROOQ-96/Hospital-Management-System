import type { Prisma } from '@prisma/client';
import prisma from '@/lib/dbConnect';
import { OutpatientError } from '@/lib/outpatient-errors';
import { bookingRoles } from '@/lib/record-access';
import { z } from 'zod';

export const billingRoles = bookingRoles;
export const billingAction = z.discriminatedUnion('action', [
  z.object({ action: z.literal('invoice'), appointmentId: z.number().int().positive(), sources: z.array(z.string().max(100)).min(1).max(500) }),
  z.object({ action: z.literal('payment'), invoiceId: z.number().int().positive(), amountMinor: z.number().int().positive().max(2147483647),
    method: z.enum(['CASH', 'CARD', 'TRANSFER']), reference: z.string().trim().max(120).optional(), requestKey: z.uuid() }),
]);

export async function billableVisit(tx: Prisma.TransactionClient, appointmentId: number) {
  const visit = await tx.appointment.findUnique({ where: { id: appointmentId }, select: {
    id: true, firstName: true, lastName: true, status: true, fee: true, appointmentType: true,
    invoices: { orderBy: { id: 'desc' }, include: { lines: true, payments: { orderBy: { id: 'asc' } } } },
    prescription: { select: { labTestRequests: { where: { status: 'COMPLETED' } }, medicines: { select: {
      medicine: { select: { medicineName: true } },
      movements: { where: { kind: 'DISPENSE' }, include: { returns: { select: { quantityDelta: true } } } },
    } } } },
  } });
  if (!visit) throw new OutpatientError('Appointment not found.', 404);
  const amounts: { sourceKey: string; description: string; amountMinor: number | null }[] = [];
  const minor = (value: number | null) => value === null || !Number.isFinite(value) || value < 0 ? null : Math.round(value * 100);
  if (visit.status !== 'CANCELLED') amounts.push({ sourceKey: `appointment:${visit.id}`, description: `Appointment · ${visit.appointmentType}`, amountMinor: minor(visit.fee) });
  for (const lab of visit.prescription?.labTestRequests ?? []) amounts.push({ sourceKey: `lab:${lab.id}`, description: `Lab · ${lab.testName}`, amountMinor: minor(lab.finalPrice ?? lab.basePriceAtRequest) });
  for (const item of visit.prescription?.medicines ?? []) {
    for (const dispense of item.movements) {
      const quantity = -dispense.quantityDelta - dispense.returns.reduce((sum, row) => sum + row.quantityDelta, 0);
      if (quantity > 0) amounts.push({ sourceKey: `medicine:${dispense.id}`, description: `${item.medicine.medicineName} × ${quantity}`,
        amountMinor: dispense.unitPriceMinor === null ? null : dispense.unitPriceMinor * quantity });
    }
  }
  const billed = new Set(visit.invoices.flatMap(invoice => invoice.lines.map(line => line.sourceKey)));
  return { appointmentId, patientName: `${visit.firstName} ${visit.lastName}`, invoices: visit.invoices, available: amounts.filter(line => !billed.has(line.sourceKey)) };
}

export async function writeBilling(actorId: string, input: z.infer<typeof billingAction>) {
  return prisma.$transaction(async tx => {
    if (input.action === 'invoice') {
      const visit = await billableVisit(tx, input.appointmentId);
      const sources = new Set(input.sources);
      const lines = visit.available.filter(line => sources.has(line.sourceKey));
      if (lines.length !== sources.size || lines.some(line => line.amountMinor === null)) throw new OutpatientError('A selected charge was already billed or has no price. Refresh the visit.');
      const priced = lines.map(line => ({ ...line, amountMinor: line.amountMinor as number }));
      const totalMinor = priced.reduce((total, line) => total + line.amountMinor, 0);
      if (totalMinor > 2147483647) throw new OutpatientError('Total exceeds maximum invoice amount.', 400);
      return tx.invoice.create({ data: { appointmentId: visit.appointmentId, patientName: visit.patientName, actorId, totalMinor, lines: { create: priced } }, include: { lines: true, payments: true } });
    }
    const reference = input.reference || null;
    const prior = await tx.invoicePayment.findUnique({ where: { requestKey: input.requestKey } });
    if (prior) {
      if (prior.invoiceId !== input.invoiceId || prior.amountMinor !== input.amountMinor || prior.method !== input.method || prior.reference !== reference || prior.actorId !== actorId) throw new OutpatientError('This payment key was already used.');
      return prior;
    }
    const invoice = await tx.invoice.findUnique({ where: { id: input.invoiceId }, include: { payments: true } });
    if (!invoice) throw new OutpatientError('Invoice not found.', 404);
    const balance = invoice.totalMinor - invoice.payments.reduce((total, payment) => total + payment.amountMinor, 0);
    if (input.amountMinor > balance) throw new OutpatientError('Payment exceeds the outstanding balance.');
    if (input.method !== 'CASH' && !reference) throw new OutpatientError('Enter the payment reference.', 400);
    return tx.invoicePayment.create({ data: { invoiceId: input.invoiceId, amountMinor: input.amountMinor, method: input.method, reference, actorId, requestKey: input.requestKey } });
  });
}

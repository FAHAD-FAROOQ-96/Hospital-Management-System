import type { Prisma } from '@prisma/client';
import prisma from '@/lib/dbConnect';
import { OutpatientError } from '@/lib/outpatient-errors';
import { bookingRoles } from '@/lib/record-access';
import { z } from 'zod';
import { invoiceTotals, paymentRemaining } from '@/lib/billing-balances';
import { activeCashierShift } from '@/lib/cashier-ledger';
import { activePatient } from '@/modules/patient/canonical-patient';

export const billingRoles = bookingRoles;
const id = z.number().int().positive();
const money = id.max(2147483647);
const sources = z.array(z.string().max(100)).min(1).max(500);
export const invoiceLedger = { lines: { include: { credits: true } }, payments: { orderBy: { id: 'asc' }, include: { refunds: { orderBy: { id: 'asc' } } } },
  payerClaim: { select: { id: true, status: true, approvedMinor: true, payments: { select: { amountMinor: true } } } } } satisfies Prisma.InvoiceInclude;
const ledger = invoiceLedger;
type Charge = { sourceKey: string; description: string; amountMinor: number | null };
export function patientInvoiceScope(userId: string): Prisma.InvoiceWhereInput {
  const patient = { ...activePatient, portalLink: { userId, enabled: true } };
  return { OR: [{ appointment: { patient } }, { careStay: { patient } }] };
}
export const billingAction = z.discriminatedUnion('action', [
  z.object({ action: z.literal('invoice'), appointmentId: id, sources }),
  z.object({ action: z.literal('inpatient-invoice'), stayId: id, sources }),
  z.object({ action: z.literal('inpatient-charge'), stayId: id, description: z.string().trim().min(1).max(160), amountMinor: money, requestKey: z.uuid() }),
  z.object({ action: z.literal('refund'), paymentId: id, amountMinor: money, kind: z.enum(['CREDIT', 'CORRECTION']),
    reason: z.string().trim().min(1).max(1000), reference: z.string().trim().max(120).optional(), requestKey: z.uuid() }),
  z.object({ action: z.literal('payment'), invoiceId: z.number().int().positive(), amountMinor: z.number().int().positive().max(2147483647),
    method: z.enum(['CASH', 'CARD', 'TRANSFER']), reference: z.string().trim().max(120).optional(), requestKey: z.uuid() }),
]);

export async function billableVisit(tx: Prisma.TransactionClient, appointmentId: number) {
  const visit = await tx.appointment.findUnique({ where: { id: appointmentId }, select: {
    id: true, firstName: true, lastName: true, status: true, fee: true, appointmentType: true,
    invoices: { orderBy: { id: 'desc' }, include: ledger },
    imagingOrders: { where: { status: 'RELEASED' }, select: { id: true, study: true, priceMinor: true } },
    prescription: { select: { labTestRequests: { where: { status: 'COMPLETED' } }, medicines: { select: {
      medicine: { select: { medicineName: true } },
      movements: { where: { kind: 'DISPENSE' }, include: { returns: { select: { quantityDelta: true } } } },
    } } } },
  } });
  if (!visit) throw new OutpatientError('Appointment not found.', 404);
  const amounts: Charge[] = [];
  const minor = (value: number | null) => value === null || !Number.isFinite(value) || value < 0 ? null : Math.round(value * 100);
  if (!['CANCELLED', 'NO_SHOW'].includes(visit.status)) amounts.push({ sourceKey: `appointment:${visit.id}`, description: `Appointment · ${visit.appointmentType}`, amountMinor: minor(visit.fee) });
  for (const lab of visit.prescription?.labTestRequests ?? []) amounts.push({ sourceKey: `lab:${lab.id}`, description: `Lab · ${lab.testName}`, amountMinor: minor(lab.finalPrice ?? lab.basePriceAtRequest) });
  for (const image of visit.imagingOrders) amounts.push({ sourceKey: `imaging:${image.id}`, description: `Imaging · ${image.study}`, amountMinor: image.priceMinor });
  for (const item of visit.prescription?.medicines ?? []) {
    for (const dispense of item.movements) {
      const quantity = -dispense.quantityDelta - dispense.returns.reduce((sum, row) => sum + row.quantityDelta, 0);
      if (quantity > 0) amounts.push({ sourceKey: `medicine:${dispense.id}`, description: `${item.medicine.medicineName} × ${quantity}`,
        amountMinor: dispense.unitPriceMinor === null ? null : dispense.unitPriceMinor * quantity });
    }
  }
  const billed = new Set(visit.invoices.flatMap(invoice => invoice.lines.map(line => line.sourceKey)));
  return { appointmentId, patientName: `${visit.firstName} ${visit.lastName}`, invoices: visit.invoices.map(invoice => ({ ...invoice, totals: invoiceTotals(invoice) })), available: amounts.filter(line => !billed.has(line.sourceKey)) };
}

export async function billableStay(tx: Prisma.TransactionClient, stayId: number) {
  const stay = await tx.careStay.findUnique({ where: { id: stayId }, select: {
    id: true, status: true, admittedAt: true, patient: { select: { firstName: true, lastName: true } },
    charges: true, invoices: { orderBy: { id: 'desc' }, include: ledger },
    imagingOrders: { where: { status: 'RELEASED' }, select: { id: true, study: true, priceMinor: true } },
    doses: { where: { status: 'GIVEN' }, select: { id: true, medicineName: true, stockUnits: true, movement: { select: { unitPriceMinor: true } }, medicine: { select: { unitPriceMinor: true } } } },
  } });
  if (!stay?.admittedAt) throw new OutpatientError('Inpatient admission not found.', 404);
  const amounts: Charge[] = stay.charges.map(charge => ({ sourceKey: `inpatient-charge:${charge.id}`, description: charge.description, amountMinor: charge.amountMinor }));
  for (const image of stay.imagingOrders) amounts.push({ sourceKey: `imaging:${image.id}`, description: `Imaging · ${image.study}`, amountMinor: image.priceMinor });
  for (const dose of stay.doses) {
    const unitPriceMinor = dose.movement?.unitPriceMinor ?? dose.medicine.unitPriceMinor;
    amounts.push({ sourceKey: `inpatient-dose:${dose.id}`, description: `${dose.medicineName} · ${dose.stockUnits} stock units`, amountMinor: unitPriceMinor === null ? null : unitPriceMinor * dose.stockUnits });
  }
  const billed = new Set(stay.invoices.flatMap(invoice => invoice.lines.map(line => line.sourceKey)));
  return { stayId, patientName: [stay.patient.firstName, stay.patient.lastName].filter(Boolean).join(' ') || 'Patient',
    invoices: stay.invoices.map(invoice => ({ ...invoice, totals: invoiceTotals(invoice) })), available: amounts.filter(line => !billed.has(line.sourceKey)) };
}

export async function writeBilling(actorId: string, input: z.infer<typeof billingAction>) {
  return prisma.$transaction(async tx => {
    if (input.action === 'inpatient-charge') {
      const previous = await tx.inpatientCharge.findUnique({ where: { requestKey: input.requestKey } });
      if (previous) {
        if (previous.stayId !== input.stayId || previous.amountMinor !== input.amountMinor || previous.description !== input.description || previous.actorId !== actorId) throw new OutpatientError('This charge key was already used.');
        return previous;
      }
      if (!await tx.careStay.findFirst({ where: { id: input.stayId, admittedAt: { not: null } }, select: { id: true } })) throw new OutpatientError('Inpatient admission not found.', 404);
      return tx.inpatientCharge.create({ data: { stayId: input.stayId, description: input.description, amountMinor: input.amountMinor, actorId, requestKey: input.requestKey } });
    }
    if (input.action === 'invoice' || input.action === 'inpatient-invoice') {
      const inpatient = input.action === 'inpatient-invoice';
      const visit = inpatient ? await billableStay(tx, input.stayId) : await billableVisit(tx, input.appointmentId);
      const sources = new Set(input.sources);
      const lines = visit.available.filter(line => sources.has(line.sourceKey));
      if (lines.length !== sources.size || lines.some(line => line.amountMinor === null)) throw new OutpatientError('A selected charge was already billed or has no price. Refresh the visit.');
      const priced = lines.map(line => ({ ...line, amountMinor: line.amountMinor as number }));
      const totalMinor = priced.reduce((total, line) => total + line.amountMinor, 0);
      if (totalMinor > 2147483647) throw new OutpatientError('Total exceeds maximum invoice amount.', 400);
      const encounter = inpatient ? { careStayId: input.stayId } : { appointmentId: input.appointmentId };
      return tx.invoice.create({ data: { ...encounter, patientName: visit.patientName, actorId, totalMinor, lines: { create: priced } }, include: ledger });
    }
    const reference = input.reference || null;
    if (input.action === 'refund') {
      const prior = await tx.invoiceRefund.findUnique({ where: { requestKey: input.requestKey } });
      if (prior) {
        if (prior.paymentId !== input.paymentId || prior.amountMinor !== input.amountMinor || prior.kind !== input.kind || prior.reason !== input.reason || prior.reference !== reference || prior.actorId !== actorId) throw new OutpatientError('This refund key was already used.');
        return prior;
      }
      const payment = await tx.invoicePayment.findUnique({ where: { id: input.paymentId }, include: { refunds: true, invoice: { include: ledger } } });
      if (!payment) throw new OutpatientError('Original payment not found.', 404);
      if (payment.payerClaimId) throw new OutpatientError('Payer remittances require payer reconciliation.');
      if (input.amountMinor > paymentRemaining(payment)) throw new OutpatientError('Refund exceeds the remaining amount on this payment.');
      if (input.kind === 'CREDIT' && input.amountMinor > invoiceTotals(payment.invoice).refundableMinor) throw new OutpatientError('Refund exceeds the invoice credit available to refund.');
      if (payment.method !== 'CASH' && !reference) throw new OutpatientError('Enter the refund transaction reference.', 400);
      const { paymentId, amountMinor, kind, reason, requestKey } = input;
      const createdAt = new Date();
      const cashierShiftId = await activeCashierShift(tx, actorId, createdAt);
      return tx.invoiceRefund.create({ data: { paymentId, amountMinor, kind, reason, reference, requestKey, actorId, createdAt, cashierShiftId } });
    }
    const prior = await tx.invoicePayment.findUnique({ where: { requestKey: input.requestKey } });
    if (prior) {
      if (prior.invoiceId !== input.invoiceId || prior.amountMinor !== input.amountMinor || prior.method !== input.method || prior.reference !== reference || prior.actorId !== actorId) throw new OutpatientError('This payment key was already used.');
      return prior;
    }
    const invoice = await tx.invoice.findUnique({ where: { id: input.invoiceId }, include: ledger });
    if (!invoice) throw new OutpatientError('Invoice not found.', 404);
    const balance = invoiceTotals(invoice).patientDueMinor;
    if (input.amountMinor > balance) throw new OutpatientError('Payment exceeds the outstanding balance.');
    if (input.method !== 'CASH' && !reference) throw new OutpatientError('Enter the payment reference.', 400);
    const createdAt = new Date();
    const cashierShiftId = await activeCashierShift(tx, actorId, createdAt);
    return tx.invoicePayment.create({ data: { invoiceId: input.invoiceId, amountMinor: input.amountMinor, method: input.method, reference, actorId, requestKey: input.requestKey, createdAt, cashierShiftId } });
  });
}

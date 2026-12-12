import { Prisma } from '@prisma/client';
import { z } from 'zod';
import prisma from '@/lib/dbConnect';
import { canonicalPatientId } from '@/modules/patient/canonical-patient';
import { OutpatientError } from '@/lib/outpatient-errors';
import { invoiceLedger } from '@/lib/billing';
import { invoiceTotals } from '@/lib/billing-balances';
import { hospitalDate } from '@/modules/appointment/calendar';

type Actor = { id: string; name: string; role?: string | null };
const id = z.number().int().positive();
const money = id.max(2147483647);
const reference = z.string().trim().min(1).max(120);
const note = z.string().trim().min(1).max(1000);
export const payerChange = z.discriminatedUnion('action', [
  z.object({ action: z.literal('payer'), id: id.optional(), name: reference, kind: z.enum(['INSURANCE', 'CORPORATE']), contact: z.string().trim().max(180), active: z.boolean() }),
  z.object({ action: z.literal('coverage'), patientId: id, payerId: id, memberRef: reference, validFrom: z.iso.date(), validTo: z.union([z.iso.date(), z.literal('')]).optional() }),
  z.object({ action: z.literal('coverage-active'), id, active: z.boolean() }),
  z.object({ action: z.literal('claim'), invoiceId: id, coverageId: id, amountMinor: money, note: z.string().trim().max(1000).optional() }),
  z.object({ action: z.literal('submit'), id, reference }),
  z.object({ action: z.literal('approve'), id, amountMinor: money, note }),
  z.object({ action: z.literal('reject'), id, note }),
  z.object({ action: z.literal('reopen'), id, amountMinor: money, note }),
  z.object({ action: z.literal('adjust'), id, amountMinor: z.number().int().min(0).max(2147483647), note }),
  z.object({ action: z.literal('remit'), id, amountMinor: money, reference, requestKey: z.uuid() }),
]);

const encounter = { appointment: { select: { patientId: true, appointmentDate: true, createdAt: true } }, careStay: { select: { patientId: true, admittedAt: true, arrivedAt: true } } } satisfies Prisma.InvoiceInclude;
const claimDetails = { invoice: { include: invoiceLedger }, events: { orderBy: { id: 'asc' as const } } } satisfies Prisma.PayerClaimInclude;

type Encounter = Prisma.InvoiceGetPayload<{ include: typeof encounter }>;
function serviceIdentity(invoice: Encounter) {
  return { patientId: invoice.appointment?.patientId ?? invoice.careStay?.patientId,
    day: invoice.appointment?.appointmentDate?.toISOString().slice(0, 10) ?? hospitalDate(invoice.appointment?.createdAt ?? invoice.careStay?.admittedAt ?? invoice.careStay?.arrivedAt ?? invoice.createdAt) };
}

export async function readPayerWorkspace(invoiceId?: number, requestedPatientId?: number) {
  const patientId = requestedPatientId ? await canonicalPatientId(prisma, requestedPatientId) : undefined;
  if (requestedPatientId && !patientId) throw new OutpatientError('Patient not found.', 404);
  const [invoice, payers, claims] = await Promise.all([
    invoiceId ? prisma.invoice.findUnique({ where: { id: invoiceId }, include: { ...encounter, ...invoiceLedger } }) : null,
    prisma.payer.findMany({ orderBy: { name: 'asc' } }),
    prisma.payerClaim.findMany({ where: { invoiceId, ...(!invoiceId && patientId ? { coverage: { patientId } } : {}) },
      include: claimDetails, orderBy: { id: 'desc' }, take: invoiceId ? 1 : 80 }),
  ]);
  if (invoiceId && !invoice) throw new OutpatientError('Invoice not found.', 404);
  const service = invoice ? serviceIdentity(invoice) : null;
  const patient = service?.patientId ?? patientId;
  const coverage = patient ? await prisma.payerCoverage.findMany({ where: { patientId: patient }, include: { payer: true }, orderBy: { id: 'desc' } }) : [];
  return { service, payers, coverage, invoice: invoice ? { id: invoice.id, patientName: invoice.patientName, totals: invoiceTotals(invoice) } : null,
    claims: claims.map(claim => ({ ...claim, invoice: { patientName: claim.invoice.patientName, totals: invoiceTotals(claim.invoice) } })) };
}

function canUsePolicy(coverage: { active: boolean; validFrom: string; validTo: string | null; payer: { active: boolean } }, day: string) {
  return coverage.active && coverage.payer.active && coverage.validFrom <= day && (!coverage.validTo || coverage.validTo >= day);
}

export async function changePayer(actor: Actor, input: z.infer<typeof payerChange>) {
  if (actor.role === 'RECEPTIONIST' && !['claim', 'submit', 'reopen'].includes(input.action)) throw new OutpatientError('An administrator must authorize this payer action.', 403);
  try {
    return await prisma.$transaction(async tx => {
      if (input.action === 'payer') {
        const data = { name: input.name, kind: input.kind, contact: input.contact || null, active: input.active };
        if (!input.id) return tx.payer.create({ data });
        const update = await tx.payer.updateMany({ where: { id: input.id }, data });
        if (!update.count) throw new OutpatientError('Payer not found.', 404);
        return { id: input.id };
      }
      if (input.action === 'coverage') {
        if (input.validTo && input.validTo < input.validFrom) throw new OutpatientError('Coverage end cannot precede its start.', 400);
        const patientId = await canonicalPatientId(tx, input.patientId);
        if (!patientId) throw new OutpatientError('Patient not found.', 404);
        if (!await tx.payer.findFirst({ where: { id: input.payerId, active: true } })) throw new OutpatientError('Choose an active payer.');
        if (await tx.payerCoverage.findFirst({ where: { patientId, payerId: input.payerId, memberRef: input.memberRef, active: true } })) throw new OutpatientError('This coverage already exists.');
        return tx.payerCoverage.create({ data: { patientId, payerId: input.payerId, memberRef: input.memberRef, validFrom: input.validFrom, validTo: input.validTo || null } });
      }
      if (input.action === 'coverage-active') {
        const result = await tx.payerCoverage.updateMany({ where: { id: input.id }, data: { active: input.active } });
        if (!result.count) throw new OutpatientError('Coverage not found.', 404);
        return { id: input.id };
      }
      const event = { actorId: actor.id, actorName: actor.name, action: input.action.toUpperCase() };
      if (input.action === 'claim') {
        const invoice = await tx.invoice.findUnique({ where: { id: input.invoiceId }, include: { ...encounter, ...invoiceLedger } });
        if (!invoice) throw new OutpatientError('Invoice not found.', 404);
        if (invoice.payerClaim) throw new OutpatientError('This invoice already has a payer claim.');
        if (input.amountMinor > invoiceTotals(invoice).balanceMinor) throw new OutpatientError('Claim exceeds the unpaid invoice balance.');
        const service = serviceIdentity(invoice);
        const coverage = await tx.payerCoverage.findUnique({ where: { id: input.coverageId }, include: { payer: true } });
        if (!coverage || coverage.patientId !== service.patientId || !canUsePolicy(coverage, service.day)) throw new OutpatientError('Coverage does not apply to this patient or service date.');
        return tx.payerClaim.create({ data: { invoiceId: invoice.id, coverageId: coverage.id, payerName: coverage.payer.name, payerKind: coverage.payer.kind,
          memberRef: coverage.memberRef, requestedMinor: input.amountMinor, events: { create: { ...event, amountMinor: input.amountMinor, note: input.note } } } });
      }
      if (input.action === 'remit') {
        const previous = await tx.invoicePayment.findUnique({ where: { requestKey: input.requestKey } });
        if (previous) {
          if (previous.payerClaimId !== input.id || previous.amountMinor !== input.amountMinor || previous.reference !== input.reference || previous.actorId !== actor.id) throw new OutpatientError('This payment key has already been used.');
          return previous;
        }
      }
      const claim = await tx.payerClaim.findUnique({ where: { id: input.id }, include: { invoice: { include: { ...encounter, ...invoiceLedger } }, payments: true, coverage: { include: { payer: true } } } });
      if (!claim) throw new OutpatientError('Payer claim not found.', 404);
      const total = invoiceTotals(claim.invoice);
      const settled = claim.payments.reduce((sum, payment) => sum + payment.amountMinor, 0);
      const data: Prisma.PayerClaimUncheckedUpdateInput = {};
      let amountMinor: number | undefined;
      let message: string | undefined;
      switch (input.action) {
        case 'submit':
          if (claim.status !== 'DRAFT') throw new OutpatientError('This claim is no longer a draft.');
          if (!canUsePolicy(claim.coverage, serviceIdentity(claim.invoice).day) || claim.requestedMinor > total.balanceMinor) throw new OutpatientError('Coverage or the unpaid balance changed. Review the invoice.');
          data.status = 'SUBMITTED'; data.reference = input.reference; message = input.reference;
          break;
        case 'approve':
          if (claim.status !== 'SUBMITTED') throw new OutpatientError('Submit the claim before approval.');
          if (input.amountMinor > claim.requestedMinor || input.amountMinor > total.balanceMinor) throw new OutpatientError('Approval exceeds the claim or unpaid balance.');
          data.status = 'APPROVED'; data.approvedMinor = input.amountMinor; amountMinor = input.amountMinor; message = input.note;
          break;
        case 'reject':
          if (claim.status !== 'SUBMITTED') throw new OutpatientError('Only submitted claims can be rejected.');
          data.status = 'REJECTED'; message = input.note;
          break;
        case 'reopen':
          if (claim.status !== 'REJECTED' || input.amountMinor > total.balanceMinor) throw new OutpatientError('Only a rejected claim with sufficient unpaid balance can be reopened.');
          data.status = 'DRAFT'; data.reference = null; data.requestedMinor = input.amountMinor; data.approvedMinor = 0;
          amountMinor = input.amountMinor; message = input.note;
          break;
        case 'adjust':
          if (claim.status !== 'APPROVED' || input.amountMinor > claim.approvedMinor || input.amountMinor < settled) throw new OutpatientError('The new allocation must cover all recorded remittances and cannot exceed the current approval.');
          data.approvedMinor = input.amountMinor;
          data.status = input.amountMinor === 0 ? 'REJECTED' : input.amountMinor === settled ? 'SETTLED' : 'APPROVED';
          amountMinor = input.amountMinor; message = input.note;
          break;
        case 'remit': {
          if (claim.status !== 'APPROVED' || input.amountMinor > claim.approvedMinor - settled || input.amountMinor > total.balanceMinor) throw new OutpatientError('Remittance exceeds the approved and outstanding amounts.');
          if (claim.payments.some(payment => payment.reference === input.reference)) throw new OutpatientError('This remittance reference is already posted on the claim.');
          const payment = await tx.invoicePayment.create({ data: { payerClaimId: claim.id, invoiceId: claim.invoiceId, amountMinor: input.amountMinor,
            method: claim.payerKind, reference: input.reference, requestKey: input.requestKey, actorId: actor.id } });
          await tx.payerClaim.update({ where: { id: claim.id }, data: { status: settled + input.amountMinor === claim.approvedMinor ? 'SETTLED' : 'APPROVED',
            events: { create: { ...event, amountMinor: input.amountMinor, note: input.reference } } } });
          return payment;
        }
      }
      return tx.payerClaim.update({ where: { id: claim.id }, data: { ...data, events: { create: { ...event, amountMinor, note: message } } } });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new OutpatientError('This payer, claim, or remittance already exists.');
    throw error;
  }
}

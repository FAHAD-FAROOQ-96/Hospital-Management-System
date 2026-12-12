import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import prisma from '@/lib/dbConnect';
import { OutpatientError } from '@/lib/outpatient-errors';
import { isManager } from '@/lib/hospital-operations';
import { byTender, cashierLedger, cashierMethods, type TenderTotal } from '@/lib/cashier-ledger';
import { hospitalDate } from '@/modules/appointment/calendar';

const id = z.number().int().positive();
const requestKey = z.uuid();
export const businessDate = z.iso.date();
const reviewDecision = z.enum(['EXPLAINED', 'UNRESOLVED']);

export const cashierAction = z.discriminatedUnion('action', [
  z.object({ action: z.literal('open'), openingCashMinor: z.number().int().nonnegative(), requestKey }),
  z.object({
    action: z.literal('close'), shiftId: id, snapshot: z.string().regex(/^[a-f0-9]{64}$/),
    observed: z.object({ CASH: z.number().int().nonnegative(), CARD: z.number().int(), TRANSFER: z.number().int() }),
    note: z.string().trim().max(1000).optional(), requestKey,
  }),
  z.object({ action: z.literal('review'), shiftId: id, decision: reviewDecision, note: z.string().trim().min(1).max(1000), requestKey }),
]);

type Actor = { id: string; name: string; role?: string | null };
const include = {
  totals: true,
  reviews: {
    orderBy: { id: 'desc' },
    select: { id: true, decision: true, note: true, reviewerName: true, createdAt: true },
  },
} satisfies Prisma.CashierShiftInclude;

function fingerprint(totals: TenderTotal[]) {
  return createHash('sha256').update(JSON.stringify(totals)).digest('hex');
}

function expected(total: TenderTotal, openingCashMinor: number) {
  return total.paidMinor - total.refundedMinor + (total.method === 'CASH' ? openingCashMinor : 0);
}

function shiftView(shift: Prisma.CashierShiftGetPayload<{ include: typeof include }>, ledger: TenderTotal[], actor: Actor) {
  const totals = shift.closedAt ? byTender(shift.totals.map(row => ({
    ...row, paidMinor: Number(row.paidMinor), refundedMinor: Number(row.refundedMinor),
  })), cashierMethods) : byTender(ledger, cashierMethods);
  const openingCashMinor = Number(shift.openingCashMinor);
  const lines = totals.map(total => {
    const expectedMinor = expected(total, openingCashMinor);
    const saved = shift.totals.find(row => row.method === total.method);
    const observedMinor = saved ? Number(saved.observedMinor) : null;
    return { ...total, expectedMinor, observedMinor, differenceMinor: observedMinor === null ? null : observedMinor - expectedMinor };
  });
  const discrepancy = lines.some(row => row.differenceMinor !== null && row.differenceMinor !== 0);
  return {
    id: shift.id, cashierName: shift.cashierName, businessDate: shift.businessDate, openingCashMinor,
    openedAt: shift.openedAt.toISOString(), closedAt: shift.closedAt?.toISOString() ?? null, note: shift.note,
    reviews: shift.reviews.map(review => ({ ...review, createdAt: review.createdAt.toISOString() })),
    canClose: !shift.closedAt && actor.id === shift.actorId,
    canReview: discrepancy && isManager(actor.role) && actor.id !== shift.actorId,
    discrepancy, lines, snapshot: shift.closedAt ? null : fingerprint(totals),
  };
}

export async function readCashier(actor: Actor, date: string) {
  return prisma.$transaction(async tx => {
    const manager = isManager(actor.role);
    const [shifts, active, ledger] = await Promise.all([
      tx.cashierShift.findMany({
        where: { businessDate: date, ...(manager ? {} : { actorId: actor.id }) },
        include, orderBy: [{ openedAt: 'desc' }, { id: 'desc' }],
      }),
      tx.cashierShift.findFirst({ where: { actorId: actor.id, closedAt: null }, select: { id: true, businessDate: true } }),
      cashierLedger(tx, { date }),
    ]);
    return {
      date, today: hospitalDate(), active,
      shifts: shifts.map(shift => shiftView(shift, ledger.filter(row => row.shiftId === shift.id), actor)),
      daily: manager ? {
        all: byTender(ledger, cashierMethods),
        unassigned: byTender(ledger.filter(row => row.shiftId === null && row.source === 'COUNTER'), cashierMethods),
        payers: byTender(ledger.filter(row => row.source === 'PAYER'), cashierMethods),
      } : null,
    };
  });
}

export async function writeCashier(actor: Actor, input: z.infer<typeof cashierAction>) {
  if (input.action === 'review' && !isManager(actor.role)) {
    throw new OutpatientError('Discrepancy review requires an administrator.', 403);
  }
  return prisma.$transaction(async tx => {
    if (input.action === 'open') {
      const prior = await tx.cashierShift.findUnique({ where: { openKey: input.requestKey } });
      if (prior) {
        if (prior.actorId !== actor.id || prior.openingCashMinor !== BigInt(input.openingCashMinor)) throw new OutpatientError('This shift key was already used.');
        return { shiftId: prior.id };
      }
      if (await tx.cashierShift.findFirst({ where: { actorId: actor.id, closedAt: null }, select: { id: true } })) {
        throw new OutpatientError('Close your current shift before opening another.');
      }
      const now = new Date();
      const shift = await tx.cashierShift.create({ data: {
        actorId: actor.id, cashierName: actor.name, businessDate: hospitalDate(now), openedAt: now,
        openingCashMinor: BigInt(input.openingCashMinor), openKey: input.requestKey,
      }, select: { id: true } });
      return { shiftId: shift.id };
    }

    const shift = await tx.cashierShift.findFirst({
      where: { id: input.shiftId, ...(input.action === 'close' ? { actorId: actor.id } : {}) }, include: { totals: true },
    });
    if (!shift) throw new OutpatientError('Cashier shift not found.', 404);
    if (input.action === 'review') {
      if (shift.actorId === actor.id) throw new OutpatientError('Another administrator must review this shift.', 403);
      const prior = await tx.cashierShiftReview.findUnique({ where: { requestKey: input.requestKey } });
      if (prior) {
        if (prior.shiftId !== shift.id || prior.reviewerId !== actor.id || prior.decision !== input.decision || prior.note !== input.note) {
          throw new OutpatientError('This review key was already used.');
        }
        return { shiftId: shift.id };
      }
      const discrepancy = shift.totals.some(row => row.observedMinor !== row.paidMinor - row.refundedMinor + (row.method === 'CASH' ? shift.openingCashMinor : BigInt(0)));
      if (!shift.closedAt || !discrepancy) throw new OutpatientError('Only closed shifts with a discrepancy can be reviewed.');
      await tx.cashierShiftReview.create({ data: {
        shiftId: shift.id, reviewerId: actor.id, reviewerName: actor.name, decision: input.decision, note: input.note, requestKey: input.requestKey,
      } });
      return { shiftId: shift.id };
    }

    const note = input.note || null;
    if (shift.closedAt) {
      const sameCounts = cashierMethods.every(method => shift.totals.some(row => row.method === method && row.observedMinor === BigInt(input.observed[method])));
      if (shift.closeKey === input.requestKey && shift.note === note && sameCounts) return { shiftId: shift.id };
      throw new OutpatientError('This shift is already closed.');
    }
    const totals = byTender(await cashierLedger(tx, { shiftId: shift.id }), cashierMethods);
    if (input.snapshot !== fingerprint(totals)) throw new OutpatientError('Posted transactions changed. Refresh the shift and check your totals before closing.');
    const discrepancy = cashierMethods.some((method, index) => input.observed[method] !== expected(totals[index], Number(shift.openingCashMinor)));
    if (discrepancy && !note) throw new OutpatientError('Add a closeout note explaining the discrepancy.', 400);
    await tx.cashierShiftTotal.createMany({ data: cashierMethods.map((method, index) => ({
      ...totals[index], method, shiftId: shift.id, paidMinor: BigInt(totals[index].paidMinor),
      refundedMinor: BigInt(totals[index].refundedMinor), observedMinor: BigInt(input.observed[method]),
    })) });
    await tx.cashierShift.update({
      where: { id: shift.id }, data: { closedAt: new Date(), closeKey: input.requestKey, note },
    });
    return { shiftId: shift.id };
  }).catch(error => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2002', 'P2028', 'P2034'].includes(error.code)) {
      throw new OutpatientError('Cashier data changed during submission. Refresh the shift and try again.');
    }
    throw error;
  });
}

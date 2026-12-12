import { Prisma } from '@prisma/client';
import { hospitalDate } from '@/modules/appointment/calendar';

export const cashierMethods = ['CASH', 'CARD', 'TRANSFER'] as const;
export type CashierMethod = typeof cashierMethods[number];
export type TenderTotal = {
  method: string;
  paidMinor: number;
  refundedMinor: number;
  paymentCount: number;
  refundCount: number;
};

type LedgerGroup = TenderTotal & { shiftId: number | null; source: 'COUNTER' | 'PAYER' };
type RawGroup = Omit<LedgerGroup, 'shiftId' | 'paidMinor' | 'refundedMinor' | 'paymentCount' | 'refundCount'> & {
  shiftId: number | bigint | null;
  paidMinor: bigint; refundedMinor: bigint; paymentCount: bigint; refundCount: bigint;
};

export async function activeCashierShift(tx: Prisma.TransactionClient, actorId: string, postedAt: Date) {
  const shift = await tx.cashierShift.findFirst({
    where: { actorId, closedAt: null, businessDate: hospitalDate(postedAt) },
    select: { id: true },
  });
  return shift?.id ?? null;
}

export async function cashierLedger(tx: Prisma.TransactionClient, selection: { date: string } | { shiftId: number }) {
  let paymentFilter: Prisma.Sql;
  let refundFilter: Prisma.Sql;
  if ('date' in selection) {
    const start = new Date(selection.date + 'T00:00:00+05:00');
    const end = new Date(start.getTime() + 86_400_000);
    // Prisma writes epoch milliseconds. Also accept SQLite's text timestamp defaults on historical rows.
    const from = start.getTime();
    const until = end.getTime();
    paymentFilter = Prisma.sql`(p."createdAt" >= ${from} AND p."createdAt" < ${until})
      OR (typeof(p."createdAt") = 'text' AND unixepoch(p."createdAt") >= ${from / 1000} AND unixepoch(p."createdAt") < ${until / 1000})`;
    refundFilter = Prisma.sql`(r."createdAt" >= ${from} AND r."createdAt" < ${until})
      OR (typeof(r."createdAt") = 'text' AND unixepoch(r."createdAt") >= ${from / 1000} AND unixepoch(r."createdAt") < ${until / 1000})`;
  } else {
    paymentFilter = Prisma.sql`p."cashierShiftId" = ${selection.shiftId}`;
    refundFilter = Prisma.sql`r."cashierShiftId" = ${selection.shiftId}`;
  }
  const rows = await tx.$queryRaw<RawGroup[]>`
    WITH posted AS (
      SELECT p."method", p."cashierShiftId" AS "shiftId",
             CASE WHEN p."payerClaimId" IS NULL THEN 'COUNTER' ELSE 'PAYER' END AS "source",
             p."amountMinor" AS "paidMinor", 0 AS "refundedMinor", 1 AS "paymentCount", 0 AS "refundCount"
        FROM "InvoicePayment" p WHERE ${paymentFilter}
      UNION ALL
      SELECT p."method", r."cashierShiftId",
             CASE WHEN p."payerClaimId" IS NULL THEN 'COUNTER' ELSE 'PAYER' END,
             0, r."amountMinor", 0, 1
        FROM "InvoiceRefund" r JOIN "InvoicePayment" p ON p."id" = r."paymentId"
       WHERE ${refundFilter}
    )
    SELECT "method", "shiftId", "source", SUM("paidMinor") AS "paidMinor", SUM("refundedMinor") AS "refundedMinor",
           SUM("paymentCount") AS "paymentCount", SUM("refundCount") AS "refundCount"
      FROM posted GROUP BY "method", "shiftId", "source" ORDER BY "method"
  `;
  return rows.map(row => ({
    ...row, shiftId: row.shiftId === null ? null : Number(row.shiftId), paidMinor: Number(row.paidMinor), refundedMinor: Number(row.refundedMinor),
    paymentCount: Number(row.paymentCount), refundCount: Number(row.refundCount),
  }));
}

export function byTender(rows: TenderTotal[], methods: readonly string[] = []): TenderTotal[] {
  const totals = new Map<string, TenderTotal>();
  const empty = (method: string) => ({ method, paidMinor: 0, refundedMinor: 0, paymentCount: 0, refundCount: 0 });
  for (const method of methods) totals.set(method, empty(method));
  for (const row of rows) {
    const total = totals.get(row.method) ?? empty(row.method);
    total.paidMinor += row.paidMinor;
    total.refundedMinor += row.refundedMinor;
    total.paymentCount += row.paymentCount;
    total.refundCount += row.refundCount;
    totals.set(row.method, total);
  }
  return [...totals.values()];
}

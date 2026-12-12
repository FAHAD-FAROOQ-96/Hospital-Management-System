CREATE TABLE "CashierShift" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "actorId" TEXT NOT NULL,
    "cashierName" TEXT NOT NULL,
    "businessDate" TEXT NOT NULL,
    "openingCashMinor" BIGINT NOT NULL CHECK ("openingCashMinor" >= 0),
    "openedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "openKey" TEXT NOT NULL,
    "closedAt" DATETIME,
    "closeKey" TEXT,
    "note" TEXT,
    CHECK (("closedAt" IS NULL AND "closeKey" IS NULL) OR ("closedAt" IS NOT NULL AND "closeKey" IS NOT NULL AND "closedAt" >= "openedAt"))
);
CREATE UNIQUE INDEX "CashierShift_openKey_key" ON "CashierShift"("openKey");
CREATE UNIQUE INDEX "CashierShift_closeKey_key" ON "CashierShift"("closeKey");
CREATE INDEX "CashierShift_businessDate_idx" ON "CashierShift"("businessDate");
CREATE INDEX "CashierShift_actorId_closedAt_idx" ON "CashierShift"("actorId", "closedAt");
CREATE UNIQUE INDEX "CashierShift_one_open_per_actor" ON "CashierShift"("actorId") WHERE "closedAt" IS NULL;

CREATE TABLE "CashierShiftTotal" (
    "shiftId" INTEGER NOT NULL,
    "method" TEXT NOT NULL CHECK ("method" IN ('CASH', 'CARD', 'TRANSFER')),
    "paidMinor" BIGINT NOT NULL CHECK ("paidMinor" >= 0),
    "refundedMinor" BIGINT NOT NULL CHECK ("refundedMinor" >= 0),
    "paymentCount" INTEGER NOT NULL CHECK ("paymentCount" >= 0),
    "refundCount" INTEGER NOT NULL CHECK ("refundCount" >= 0),
    "observedMinor" BIGINT NOT NULL CHECK ("method" <> 'CASH' OR "observedMinor" >= 0),
    PRIMARY KEY ("shiftId", "method"),
    CONSTRAINT "CashierShiftTotal_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "CashierShift"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "CashierShiftReview" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "shiftId" INTEGER NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "reviewerName" TEXT NOT NULL,
    "decision" TEXT NOT NULL CHECK ("decision" IN ('EXPLAINED', 'UNRESOLVED')),
    "note" TEXT NOT NULL CHECK (length(trim("note")) > 0),
    "requestKey" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CashierShiftReview_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "CashierShift"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "CashierShiftReview_requestKey_key" ON "CashierShiftReview"("requestKey");
CREATE INDEX "CashierShiftReview_shiftId_id_idx" ON "CashierShiftReview"("shiftId", "id");

ALTER TABLE "InvoicePayment" ADD COLUMN "cashierShiftId" INTEGER REFERENCES "CashierShift"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InvoiceRefund" ADD COLUMN "cashierShiftId" INTEGER REFERENCES "CashierShift"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "InvoicePayment_cashierShiftId_idx" ON "InvoicePayment"("cashierShiftId");
CREATE INDEX "InvoicePayment_createdAt_idx" ON "InvoicePayment"("createdAt");
CREATE INDEX "InvoiceRefund_cashierShiftId_idx" ON "InvoiceRefund"("cashierShiftId");

CREATE TRIGGER "CashierShift_close_once" BEFORE UPDATE ON "CashierShift"
WHEN OLD."closedAt" IS NOT NULL OR NEW."closedAt" IS NULL
  OR NEW."id" IS NOT OLD."id" OR NEW."actorId" IS NOT OLD."actorId"
  OR NEW."cashierName" IS NOT OLD."cashierName" OR NEW."businessDate" IS NOT OLD."businessDate"
  OR NEW."openingCashMinor" IS NOT OLD."openingCashMinor" OR NEW."openKey" IS NOT OLD."openKey"
  OR NEW."openedAt" IS NOT OLD."openedAt"
  OR (SELECT count(*) FROM "CashierShiftTotal" WHERE "shiftId" = OLD."id") <> 3
BEGIN SELECT RAISE(ABORT, 'Cashier shift can only be closed once with three method totals'); END;

CREATE TRIGGER "CashierShift_keep" BEFORE DELETE ON "CashierShift"
BEGIN SELECT RAISE(ABORT, 'Cashier shifts are retained'); END;

CREATE TRIGGER "CashierShiftTotal_open" BEFORE INSERT ON "CashierShiftTotal"
WHEN NOT EXISTS (SELECT 1 FROM "CashierShift" WHERE "id" = NEW."shiftId" AND "closedAt" IS NULL)
BEGIN SELECT RAISE(ABORT, 'Cashier totals require an open shift'); END;

CREATE TRIGGER "CashierShiftTotal_immutable" BEFORE UPDATE ON "CashierShiftTotal"
BEGIN SELECT RAISE(ABORT, 'Cashier shift totals are immutable'); END;

CREATE TRIGGER "CashierShiftTotal_keep" BEFORE DELETE ON "CashierShiftTotal"
BEGIN SELECT RAISE(ABORT, 'Cashier shift totals are retained'); END;

CREATE TRIGGER "CashierShiftReview_closed" BEFORE INSERT ON "CashierShiftReview"
WHEN NOT EXISTS (SELECT 1 FROM "CashierShift" WHERE "id" = NEW."shiftId" AND "closedAt" IS NOT NULL AND "actorId" <> NEW."reviewerId")
BEGIN SELECT RAISE(ABORT, 'Cashier review requires a closed shift and a different reviewer'); END;

CREATE TRIGGER "CashierShiftReview_immutable" BEFORE UPDATE ON "CashierShiftReview"
BEGIN SELECT RAISE(ABORT, 'Cashier reviews are append-only'); END;

CREATE TRIGGER "CashierShiftReview_keep" BEFORE DELETE ON "CashierShiftReview"
BEGIN SELECT RAISE(ABORT, 'Cashier reviews are retained'); END;

CREATE TRIGGER "InvoicePayment_cashier_insert" BEFORE INSERT ON "InvoicePayment"
WHEN NEW."cashierShiftId" IS NOT NULL AND (
  NEW."payerClaimId" IS NOT NULL OR NOT EXISTS (
    SELECT 1 FROM "CashierShift" WHERE "id" = NEW."cashierShiftId" AND "actorId" = NEW."actorId" AND "closedAt" IS NULL
  )
)
BEGIN SELECT RAISE(ABORT, 'Counter payment requires the posting cashier''s open shift'); END;

CREATE TRIGGER "InvoiceRefund_cashier_insert" BEFORE INSERT ON "InvoiceRefund"
WHEN NEW."cashierShiftId" IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM "CashierShift" WHERE "id" = NEW."cashierShiftId" AND "actorId" = NEW."actorId" AND "closedAt" IS NULL
)
BEGIN SELECT RAISE(ABORT, 'Counter refund requires the posting cashier''s open shift'); END;

CREATE TRIGGER "InvoicePayment_cashier_immutable" BEFORE UPDATE ON "InvoicePayment"
WHEN OLD."cashierShiftId" IS NOT NULL OR NEW."cashierShiftId" IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'Shift payments are immutable'); END;

CREATE TRIGGER "InvoiceRefund_cashier_immutable" BEFORE UPDATE ON "InvoiceRefund"
WHEN OLD."cashierShiftId" IS NOT NULL OR NEW."cashierShiftId" IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'Shift refunds are immutable'); END;

CREATE TRIGGER "InvoicePayment_cashier_keep" BEFORE DELETE ON "InvoicePayment"
WHEN OLD."cashierShiftId" IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'Shift payments are retained'); END;

CREATE TRIGGER "InvoiceRefund_cashier_keep" BEFORE DELETE ON "InvoiceRefund"
WHEN OLD."cashierShiftId" IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'Shift refunds are retained'); END;

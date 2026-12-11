PRAGMA foreign_keys=OFF;
BEGIN IMMEDIATE;

-- CreateTable
CREATE TABLE "InvoiceCredit" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "invoiceLineId" INTEGER NOT NULL,
    "stockMovementId" INTEGER NOT NULL,
    "amountMinor" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "InvoiceCredit_invoiceLineId_fkey" FOREIGN KEY ("invoiceLineId") REFERENCES "InvoiceLine" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "InvoiceCredit_stockMovementId_fkey" FOREIGN KEY ("stockMovementId") REFERENCES "StockMovement" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "InvoiceRefund" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "paymentId" INTEGER NOT NULL,
    "amountMinor" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "reference" TEXT,
    "actorId" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "InvoiceRefund_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "InvoicePayment" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "InpatientDose" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "stayId" INTEGER NOT NULL,
    "medicineId" INTEGER NOT NULL,
    "medicineName" TEXT NOT NULL,
    "dose" TEXT NOT NULL,
    "route" TEXT NOT NULL,
    "notes" TEXT,
    "stockUnits" INTEGER NOT NULL,
    "dueAt" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ORDERED',
    "orderedById" TEXT NOT NULL,
    "orderedByName" TEXT NOT NULL,
    "orderedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "chartedAt" DATETIME,
    "administeredAt" DATETIME,
    "chartedById" TEXT,
    "chartedByName" TEXT,
    "chartNote" TEXT,
    "movementId" INTEGER,
    CONSTRAINT "InpatientDose_stayId_fkey" FOREIGN KEY ("stayId") REFERENCES "CareStay" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "InpatientDose_medicineId_fkey" FOREIGN KEY ("medicineId") REFERENCES "Medicine" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "InpatientDose_movementId_fkey" FOREIGN KEY ("movementId") REFERENCES "StockMovement" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "InpatientCharge" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "stayId" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "amountMinor" INTEGER NOT NULL,
    "actorId" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "InpatientCharge_stayId_fkey" FOREIGN KEY ("stayId") REFERENCES "CareStay" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- RedefineTables
CREATE TABLE "new_Invoice" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "appointmentId" INTEGER,
    "careStayId" INTEGER,
    "patientName" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "totalMinor" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Invoice_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Invoice_careStayId_fkey" FOREIGN KEY ("careStayId") REFERENCES "CareStay" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Invoice_one_encounter" CHECK (("appointmentId" IS NULL) <> ("careStayId" IS NULL))
);
INSERT INTO "new_Invoice" ("actorId", "appointmentId", "createdAt", "id", "patientName", "totalMinor") SELECT "actorId", "appointmentId", "createdAt", "id", "patientName", "totalMinor" FROM "Invoice";
DROP TABLE "Invoice";
ALTER TABLE "new_Invoice" RENAME TO "Invoice";
CREATE INDEX "Invoice_appointmentId_idx" ON "Invoice"("appointmentId");
CREATE INDEX "Invoice_careStayId_idx" ON "Invoice"("careStayId");

-- CreateIndex
CREATE UNIQUE INDEX "InvoiceCredit_stockMovementId_key" ON "InvoiceCredit"("stockMovementId");

-- CreateIndex
CREATE INDEX "InvoiceCredit_invoiceLineId_idx" ON "InvoiceCredit"("invoiceLineId");

-- CreateIndex
CREATE INDEX "InvoiceCredit_createdAt_idx" ON "InvoiceCredit"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "InvoiceRefund_requestKey_key" ON "InvoiceRefund"("requestKey");

-- CreateIndex
CREATE INDEX "InvoiceRefund_paymentId_idx" ON "InvoiceRefund"("paymentId");

-- CreateIndex
CREATE INDEX "InvoiceRefund_createdAt_idx" ON "InvoiceRefund"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "InpatientDose_movementId_key" ON "InpatientDose"("movementId");

-- CreateIndex
CREATE INDEX "InpatientDose_stayId_dueAt_idx" ON "InpatientDose"("stayId", "dueAt");

-- CreateIndex
CREATE UNIQUE INDEX "InpatientCharge_requestKey_key" ON "InpatientCharge"("requestKey");

-- CreateIndex
CREATE INDEX "InpatientCharge_stayId_idx" ON "InpatientCharge"("stayId");

-- Reject the upgrade before committing if any invoice relationship was broken.
CREATE TEMP TABLE "phase6_foreign_key_guard" ("violations" INTEGER CHECK ("violations" = 0));
INSERT INTO "phase6_foreign_key_guard" SELECT COUNT(*) FROM pragma_foreign_key_check;
DROP TABLE "phase6_foreign_key_guard";
COMMIT;
PRAGMA foreign_keys=ON;

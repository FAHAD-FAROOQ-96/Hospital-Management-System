BEGIN IMMEDIATE;

-- AlterTable
ALTER TABLE "LabTestRequest" ADD COLUMN "releasedById" TEXT;
ALTER TABLE "LabTestRequest" ADD COLUMN "releasedReport" TEXT;

-- AlterTable
ALTER TABLE "Medicine" ADD COLUMN "unitPriceMinor" INTEGER;

-- CreateTable
CREATE TABLE "StockMovement" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "medicineId" INTEGER NOT NULL,
    "prescriptionMedicineId" INTEGER,
    "kind" TEXT NOT NULL,
    "quantityDelta" INTEGER NOT NULL,
    "balanceAfter" INTEGER NOT NULL,
    "unitPriceMinor" INTEGER,
    "actorId" TEXT,
    "requestKey" TEXT,
    "returnOfId" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StockMovement_medicineId_fkey" FOREIGN KEY ("medicineId") REFERENCES "Medicine" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "StockMovement_prescriptionMedicineId_fkey" FOREIGN KEY ("prescriptionMedicineId") REFERENCES "PrescriptionMedicine" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "StockMovement_returnOfId_fkey" FOREIGN KEY ("returnOfId") REFERENCES "StockMovement" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Invoice" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "appointmentId" INTEGER NOT NULL,
    "patientName" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "totalMinor" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Invoice_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "InvoiceLine" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "invoiceId" INTEGER NOT NULL,
    "sourceKey" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "amountMinor" INTEGER NOT NULL,
    CONSTRAINT "InvoiceLine_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "InvoicePayment" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "invoiceId" INTEGER NOT NULL,
    "amountMinor" INTEGER NOT NULL,
    "method" TEXT NOT NULL,
    "reference" TEXT,
    "actorId" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "InvoicePayment_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

ALTER TABLE "Test" ADD COLUMN "laboratoryTestId" TEXT CONSTRAINT "Test_laboratoryTestId_fkey" REFERENCES "laboratory_tests" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE UNIQUE INDEX "Test_laboratoryTestId_key" ON "Test"("laboratoryTestId");

-- Link only names that identify a single entry in each catalog.
UPDATE "Test" AS t SET "laboratoryTestId" = (
    SELECT MIN(l."id") FROM "laboratory_tests" AS l WHERE l."name" = t."testName" COLLATE NOCASE HAVING COUNT(*) = 1
)
WHERE t."deletedAt" IS NULL AND (
    SELECT COUNT(*) FROM "Test" AS other WHERE other."testName" = t."testName" COLLATE NOCASE AND other."deletedAt" IS NULL
) = 1;

INSERT INTO "StockMovement" ("medicineId", "kind", "quantityDelta", "balanceAfter")
SELECT "id", 'OPENING', "stock", "stock" FROM "Medicine";

-- CreateIndex
CREATE UNIQUE INDEX "StockMovement_requestKey_key" ON "StockMovement"("requestKey");

-- CreateIndex
CREATE INDEX "StockMovement_medicineId_id_idx" ON "StockMovement"("medicineId", "id");

-- CreateIndex
CREATE INDEX "StockMovement_prescriptionMedicineId_idx" ON "StockMovement"("prescriptionMedicineId");

-- CreateIndex
CREATE INDEX "Invoice_appointmentId_idx" ON "Invoice"("appointmentId");

-- CreateIndex
CREATE UNIQUE INDEX "InvoiceLine_sourceKey_key" ON "InvoiceLine"("sourceKey");

-- CreateIndex
CREATE INDEX "InvoiceLine_invoiceId_idx" ON "InvoiceLine"("invoiceId");

-- CreateIndex
CREATE UNIQUE INDEX "InvoicePayment_requestKey_key" ON "InvoicePayment"("requestKey");

-- CreateIndex
CREATE INDEX "InvoicePayment_invoiceId_idx" ON "InvoicePayment"("invoiceId");

COMMIT;

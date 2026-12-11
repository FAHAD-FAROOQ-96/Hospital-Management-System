BEGIN IMMEDIATE;

-- CreateTable
CREATE TABLE "ImagingOrder" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "appointmentId" INTEGER,
    "careStayId" INTEGER,
    "doctorId" INTEGER NOT NULL,
    "modality" TEXT NOT NULL,
    "study" TEXT NOT NULL,
    "indication" TEXT NOT NULL,
    "priority" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ORDERED',
    "priceMinor" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "scheduledAt" DATETIME,
    "performedAt" DATETIME,
    "accession" TEXT,
    "studyUrl" TEXT,
    "findings" TEXT,
    "impression" TEXT,
    "releasedAt" DATETIME,
    "releasedByName" TEXT,
    CHECK ((appointmentId IS NULL) <> (careStayId IS NULL)),
    CONSTRAINT "ImagingOrder_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ImagingOrder_careStayId_fkey" FOREIGN KEY ("careStayId") REFERENCES "CareStay" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ImagingOrder_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "Doctor" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ImagingEvent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "orderId" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "note" TEXT,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ImagingEvent_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "ImagingOrder" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ExternalLabPartner" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "contact" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true
);

-- CreateTable
CREATE TABLE "ExternalLabOrder" (
    "labTestRequestId" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "partnerId" INTEGER NOT NULL,
    "partnerName" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'REFERRED',
    "sentAt" DATETIME,
    "receivedAt" DATETIME,
    "reportReference" TEXT,
    "resultText" TEXT,
    "note" TEXT,
    CONSTRAINT "ExternalLabOrder_labTestRequestId_fkey" FOREIGN KEY ("labTestRequestId") REFERENCES "LabTestRequest" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ExternalLabOrder_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "ExternalLabPartner" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ExternalLabEvent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "labTestRequestId" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ExternalLabEvent_labTestRequestId_fkey" FOREIGN KEY ("labTestRequestId") REFERENCES "ExternalLabOrder" ("labTestRequestId") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Payer" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "contact" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true
);

-- CreateTable
CREATE TABLE "PayerCoverage" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "patientId" INTEGER NOT NULL,
    "payerId" INTEGER NOT NULL,
    "memberRef" TEXT NOT NULL,
    "validFrom" TEXT NOT NULL,
    "validTo" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "PayerCoverage_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PayerCoverage_payerId_fkey" FOREIGN KEY ("payerId") REFERENCES "Payer" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PayerClaim" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "invoiceId" INTEGER NOT NULL,
    "coverageId" INTEGER NOT NULL,
    "payerName" TEXT NOT NULL,
    "payerKind" TEXT NOT NULL,
    "memberRef" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "requestedMinor" INTEGER NOT NULL,
    "approvedMinor" INTEGER NOT NULL DEFAULT 0,
    "reference" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PayerClaim_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PayerClaim_coverageId_fkey" FOREIGN KEY ("coverageId") REFERENCES "PayerCoverage" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PayerClaimEvent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "claimId" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "note" TEXT,
    "amountMinor" INTEGER,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PayerClaimEvent_claimId_fkey" FOREIGN KEY ("claimId") REFERENCES "PayerClaim" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- Existing payments and their dependent refund rows stay in place.
ALTER TABLE "InvoicePayment" ADD COLUMN "payerClaimId" INTEGER
    CONSTRAINT "InvoicePayment_payerClaimId_fkey" REFERENCES "PayerClaim" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "InvoicePayment_payerClaimId_idx" ON "InvoicePayment"("payerClaimId");

-- CreateIndex
CREATE UNIQUE INDEX "ImagingOrder_accession_key" ON "ImagingOrder"("accession");

-- CreateIndex
CREATE INDEX "ImagingOrder_appointmentId_idx" ON "ImagingOrder"("appointmentId");

-- CreateIndex
CREATE INDEX "ImagingOrder_careStayId_idx" ON "ImagingOrder"("careStayId");

-- CreateIndex
CREATE INDEX "ImagingOrder_status_scheduledAt_idx" ON "ImagingOrder"("status", "scheduledAt");

-- CreateIndex
CREATE INDEX "ImagingOrder_doctorId_createdAt_idx" ON "ImagingOrder"("doctorId", "createdAt");

-- CreateIndex
CREATE INDEX "ImagingEvent_orderId_id_idx" ON "ImagingEvent"("orderId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "ExternalLabPartner_name_key" ON "ExternalLabPartner"("name");

-- CreateIndex
CREATE INDEX "ExternalLabOrder_status_idx" ON "ExternalLabOrder"("status");

-- CreateIndex
CREATE UNIQUE INDEX "ExternalLabOrder_partnerId_reference_key" ON "ExternalLabOrder"("partnerId", "reference");

-- CreateIndex
CREATE INDEX "ExternalLabEvent_labTestRequestId_id_idx" ON "ExternalLabEvent"("labTestRequestId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Payer_name_key" ON "Payer"("name");

-- CreateIndex
CREATE INDEX "PayerCoverage_patientId_active_idx" ON "PayerCoverage"("patientId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "PayerClaim_invoiceId_key" ON "PayerClaim"("invoiceId");

-- CreateIndex
CREATE INDEX "PayerClaim_status_createdAt_idx" ON "PayerClaim"("status", "createdAt");

-- CreateIndex
CREATE INDEX "PayerClaimEvent_claimId_id_idx" ON "PayerClaimEvent"("claimId", "id");

COMMIT;

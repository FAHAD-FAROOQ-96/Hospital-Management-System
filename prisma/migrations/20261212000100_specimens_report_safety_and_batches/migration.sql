BEGIN IMMEDIATE;

-- CreateTable
CREATE TABLE "LabSpecimen" (
    "requestId" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "identifier" TEXT NOT NULL,
    "recordedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actorId" TEXT NOT NULL,
    CONSTRAINT "LabSpecimen_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "LabTestRequest" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "LabReportRevision" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "requestId" INTEGER NOT NULL,
    "version" INTEGER NOT NULL,
    "snapshot" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "publishedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "requestKey" TEXT NOT NULL,
    CONSTRAINT "LabReportRevision_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "LabTestRequest" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "LabCriticalAlert" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "requestId" INTEGER NOT NULL,
    "version" INTEGER NOT NULL,
    "message" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "flaggedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LabCriticalAlert_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "LabTestRequest" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "LabCriticalAcknowledgement" (
    "alertId" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "acknowledgedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LabCriticalAcknowledgement_alertId_fkey" FOREIGN KEY ("alertId") REFERENCES "LabCriticalAlert" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MedicineBatch" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "medicineId" INTEGER NOT NULL,
    "lot" TEXT NOT NULL,
    "expiresOn" TEXT NOT NULL,
    "onHand" INTEGER NOT NULL DEFAULT 0,
    "quarantined" INTEGER NOT NULL DEFAULT 0,
    CHECK ("onHand" >= 0 AND "quarantined" >= 0),
    CONSTRAINT "MedicineBatch_medicineId_fkey" FOREIGN KEY ("medicineId") REFERENCES "Medicine" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "StockBatchAllocation" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "movementId" INTEGER NOT NULL,
    "batchId" INTEGER NOT NULL,
    "quantityDelta" INTEGER NOT NULL,
    "bucket" TEXT NOT NULL,
    "reason" TEXT,
    CHECK ("quantityDelta" <> 0 AND "bucket" IN ('ON_HAND', 'QUARANTINE')),
    CONSTRAINT "StockBatchAllocation_movementId_fkey" FOREIGN KEY ("movementId") REFERENCES "StockMovement" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "StockBatchAllocation_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "MedicineBatch" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "LabSpecimen_identifier_key" ON "LabSpecimen"("identifier");

-- CreateIndex
CREATE UNIQUE INDEX "LabReportRevision_requestKey_key" ON "LabReportRevision"("requestKey");

-- CreateIndex
CREATE UNIQUE INDEX "LabReportRevision_requestId_version_key" ON "LabReportRevision"("requestId", "version");

-- CreateIndex
CREATE INDEX "LabCriticalAlert_flaggedAt_idx" ON "LabCriticalAlert"("flaggedAt");

-- CreateIndex
CREATE UNIQUE INDEX "LabCriticalAlert_requestId_version_key" ON "LabCriticalAlert"("requestId", "version");

-- CreateIndex
CREATE INDEX "MedicineBatch_medicineId_expiresOn_id_idx" ON "MedicineBatch"("medicineId", "expiresOn", "id");

-- CreateIndex
CREATE UNIQUE INDEX "MedicineBatch_medicineId_lot_key" ON "MedicineBatch"("medicineId", "lot");

-- CreateIndex
CREATE INDEX "StockBatchAllocation_batchId_idx" ON "StockBatchAllocation"("batchId");

-- CreateIndex
CREATE UNIQUE INDEX "StockBatchAllocation_movementId_batchId_key" ON "StockBatchAllocation"("movementId", "batchId");

CREATE TRIGGER "LabReportRevision_no_update"
BEFORE UPDATE ON "LabReportRevision"
BEGIN
    SELECT RAISE(ABORT, 'Published lab revisions are immutable');
END;

CREATE TRIGGER "LabReportRevision_no_delete"
BEFORE DELETE ON "LabReportRevision"
BEGIN
    SELECT RAISE(ABORT, 'Published lab revisions are immutable');
END;

CREATE TRIGGER "StockBatchAllocation_same_medicine"
BEFORE INSERT ON "StockBatchAllocation"
WHEN NOT EXISTS (SELECT 1 FROM "StockMovement" movement JOIN "MedicineBatch" batch
    ON movement."medicineId" = batch."medicineId" WHERE movement."id" = NEW."movementId" AND batch."id" = NEW."batchId")
BEGIN
    SELECT RAISE(ABORT, 'Batch and movement medicine must match');
END;

COMMIT;

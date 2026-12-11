BEGIN IMMEDIATE;

-- CreateTable
CREATE TABLE "FacilityIdentity" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "code" TEXT NOT NULL,
    CHECK ("id" = 1)
);

-- CreateTable
CREATE TABLE "FacilityPatientIdentity" (
    "patientId" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "key" TEXT NOT NULL,
    CONSTRAINT "FacilityPatientIdentity_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FacilityOutbound" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "stayId" INTEGER NOT NULL,
    "target" TEXT NOT NULL,
    "packet" TEXT NOT NULL,
    "offeredById" TEXT NOT NULL,
    "offeredByName" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" DATETIME,
    "cancelledAt" DATETIME,
    "destinationStay" INTEGER,
    "completedById" TEXT,
    CHECK ("completedAt" IS NULL OR "cancelledAt" IS NULL),
    CHECK (("completedAt" IS NULL) = ("destinationStay" IS NULL)),
    CONSTRAINT "FacilityOutbound_stayId_fkey" FOREIGN KEY ("stayId") REFERENCES "CareStay" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FacilityInbound" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "stayId" INTEGER NOT NULL,
    "source" TEXT NOT NULL,
    "sourceStay" INTEGER NOT NULL,
    "handoff" TEXT NOT NULL,
    "receipt" TEXT NOT NULL,
    "acceptedById" TEXT NOT NULL,
    "acceptedByName" TEXT NOT NULL,
    "acceptedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FacilityInbound_stayId_fkey" FOREIGN KEY ("stayId") REFERENCES "CareStay" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FacilityDeclined" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "source" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "receipt" TEXT NOT NULL,
    "declinedById" TEXT NOT NULL,
    "declinedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "FacilityReportSnapshot" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "source" TEXT NOT NULL,
    "from" TEXT NOT NULL,
    "to" TEXT NOT NULL,
    "generatedAt" DATETIME NOT NULL,
    "metrics" TEXT NOT NULL,
    "importedBy" TEXT NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "FacilityIdentity_code_key" ON "FacilityIdentity"("code");

-- CreateIndex
CREATE UNIQUE INDEX "FacilityPatientIdentity_key_key" ON "FacilityPatientIdentity"("key");

-- CreateIndex
CREATE INDEX "FacilityOutbound_createdAt_idx" ON "FacilityOutbound"("createdAt");

-- CreateIndex
CREATE INDEX "FacilityOutbound_target_completedAt_idx" ON "FacilityOutbound"("target", "completedAt");

-- CreateIndex
CREATE INDEX "FacilityOutbound_stayId_idx" ON "FacilityOutbound"("stayId");

-- CreateIndex
CREATE UNIQUE INDEX "FacilityInbound_stayId_key" ON "FacilityInbound"("stayId");

-- CreateIndex
CREATE INDEX "FacilityInbound_source_acceptedAt_idx" ON "FacilityInbound"("source", "acceptedAt");

-- CreateIndex
CREATE INDEX "FacilityReportSnapshot_from_to_idx" ON "FacilityReportSnapshot"("from", "to");

-- CreateIndex
CREATE UNIQUE INDEX "FacilityReportSnapshot_source_from_to_key" ON "FacilityReportSnapshot"("source", "from", "to");

CREATE UNIQUE INDEX "FacilityOutbound_one_open_per_stay"
ON "FacilityOutbound" ("stayId") WHERE "completedAt" IS NULL AND "cancelledAt" IS NULL;

CREATE TRIGGER "FacilityIdentity_no_update"
BEFORE UPDATE ON "FacilityIdentity"
BEGIN
    SELECT RAISE(ABORT, 'The facility database binding is immutable');
END;

CREATE TRIGGER "FacilityIdentity_no_delete"
BEFORE DELETE ON "FacilityIdentity"
BEGIN
    SELECT RAISE(ABORT, 'The facility database binding is immutable');
END;

COMMIT;

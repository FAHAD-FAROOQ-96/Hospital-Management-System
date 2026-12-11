BEGIN IMMEDIATE;

-- CreateTable
CREATE TABLE "BloodDonor" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "reference" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "phone" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "BloodUnit" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "identifier" TEXT NOT NULL,
    "donationRef" TEXT NOT NULL,
    "donorId" INTEGER NOT NULL,
    "component" TEXT NOT NULL,
    "group" TEXT NOT NULL,
    "storage" TEXT NOT NULL,
    "collectedAt" DATETIME NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'QUARANTINED',
    CHECK ("expiresAt" > "collectedAt"),
    CHECK ("status" IN ('QUARANTINED','AVAILABLE','RESERVED','ISSUED','IN_PROGRESS','TRANSFUSED','DISCARDED')),
    CONSTRAINT "BloodUnit_donorId_fkey" FOREIGN KEY ("donorId") REFERENCES "BloodDonor" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "BloodRequest" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "patientId" INTEGER NOT NULL,
    "doctorId" INTEGER NOT NULL,
    "nurseId" TEXT NOT NULL,
    "appointmentId" INTEGER,
    "careStayId" INTEGER,
    "unitId" INTEGER,
    "component" TEXT NOT NULL,
    "indication" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'REQUESTED',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" DATETIME,
    "endedAt" DATETIME,
    CHECK (("appointmentId" IS NULL) <> ("careStayId" IS NULL)),
    CHECK ("status" IN ('REQUESTED','RESERVED','ISSUED','IN_PROGRESS','COMPLETED','STOPPED','CANCELLED')),
    CHECK (("unitId" IS NULL) = ("status" IN ('REQUESTED','CANCELLED'))),
    CONSTRAINT "BloodRequest_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "BloodRequest_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "Doctor" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "BloodRequest_nurseId_fkey" FOREIGN KEY ("nurseId") REFERENCES "user" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "BloodRequest_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "BloodRequest_careStayId_fkey" FOREIGN KEY ("careStayId") REFERENCES "CareStay" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "BloodRequest_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "BloodUnit" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "BloodCompatibility" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "requestId" INTEGER NOT NULL,
    "unitId" INTEGER NOT NULL,
    "specimenRef" TEXT NOT NULL,
    "reportRef" TEXT NOT NULL,
    "recipientGroup" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "validUntil" DATETIME,
    "notes" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "recordedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK ("outcome" IN ('COMPATIBLE','INCOMPATIBLE','INCONCLUSIVE')),
    CHECK (("validUntil" IS NOT NULL) = ("outcome" = 'COMPATIBLE')),
    CONSTRAINT "BloodCompatibility_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "BloodRequest" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "BloodCompatibility_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "BloodUnit" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "BloodBankEvent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "donorId" INTEGER,
    "requestId" INTEGER,
    "unitId" INTEGER,
    "kind" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "recordedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "details" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    CONSTRAINT "BloodBankEvent_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "BloodRequest" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "BloodBankEvent_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "BloodUnit" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "BloodBankEvent_donorId_fkey" FOREIGN KEY ("donorId") REFERENCES "BloodDonor" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "BloodDonor_reference_key" ON "BloodDonor"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "BloodUnit_identifier_key" ON "BloodUnit"("identifier");

-- CreateIndex
CREATE INDEX "BloodUnit_status_expiresAt_idx" ON "BloodUnit"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "BloodUnit_donorId_idx" ON "BloodUnit"("donorId");

-- CreateIndex
CREATE INDEX "BloodRequest_appointmentId_status_idx" ON "BloodRequest"("appointmentId", "status");

-- CreateIndex
CREATE INDEX "BloodRequest_careStayId_status_idx" ON "BloodRequest"("careStayId", "status");

-- CreateIndex
CREATE INDEX "BloodRequest_doctorId_status_idx" ON "BloodRequest"("doctorId", "status");

-- CreateIndex
CREATE INDEX "BloodRequest_nurseId_status_idx" ON "BloodRequest"("nurseId", "status");

-- CreateIndex
CREATE INDEX "BloodRequest_unitId_status_idx" ON "BloodRequest"("unitId", "status");

-- CreateIndex
CREATE INDEX "BloodCompatibility_requestId_id_idx" ON "BloodCompatibility"("requestId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "BloodCompatibility_requestId_unitId_reportRef_key" ON "BloodCompatibility"("requestId", "unitId", "reportRef");

-- CreateIndex
CREATE UNIQUE INDEX "BloodBankEvent_requestKey_key" ON "BloodBankEvent"("requestKey");

-- CreateIndex
CREATE INDEX "BloodBankEvent_requestId_id_idx" ON "BloodBankEvent"("requestId", "id");

-- CreateIndex
CREATE INDEX "BloodBankEvent_unitId_id_idx" ON "BloodBankEvent"("unitId", "id");

-- CreateIndex
CREATE INDEX "BloodBankEvent_donorId_id_idx" ON "BloodBankEvent"("donorId", "id");

CREATE UNIQUE INDEX "BloodRequest_one_active_per_unit" ON "BloodRequest" ("unitId")
WHERE "status" IN ('RESERVED','ISSUED','IN_PROGRESS');

CREATE TRIGGER "BloodRequest_encounter_patient"
BEFORE INSERT ON "BloodRequest"
WHEN NOT (EXISTS (SELECT 1 FROM "Appointment" WHERE "id" = NEW."appointmentId" AND "patientId" = NEW."patientId") OR
          EXISTS (SELECT 1 FROM "CareStay" WHERE "id" = NEW."careStayId" AND "patientId" = NEW."patientId"))
BEGIN
    SELECT RAISE(ABORT, 'Blood request must match the encounter patient');
END;

CREATE TRIGGER "BloodCompatibility_no_update"
BEFORE UPDATE ON "BloodCompatibility"
BEGIN
    SELECT RAISE(ABORT, 'Blood compatibility results are append-only');
END;

CREATE TRIGGER "BloodCompatibility_no_delete"
BEFORE DELETE ON "BloodCompatibility"
BEGIN
    SELECT RAISE(ABORT, 'Blood compatibility results are append-only');
END;

CREATE TRIGGER "BloodBankEvent_no_update"
BEFORE UPDATE ON "BloodBankEvent"
BEGIN
    SELECT RAISE(ABORT, 'Blood bank events are append-only');
END;

CREATE TRIGGER "BloodBankEvent_no_delete"
BEFORE DELETE ON "BloodBankEvent"
BEGIN
    SELECT RAISE(ABORT, 'Blood bank events are append-only');
END;

COMMIT;

BEGIN IMMEDIATE;

-- CreateTable
CREATE TABLE "CareWard" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "CareBed" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "wardId" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "CareBed_wardId_fkey" FOREIGN KEY ("wardId") REFERENCES "CareWard" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CareStay" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "patientId" INTEGER NOT NULL,
    "doctorId" INTEGER,
    "source" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'WAITING',
    "arrivalReason" TEXT NOT NULL,
    "arrivedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "admittedAt" DATETIME,
    "endedAt" DATETIME,
    CONSTRAINT "CareStay_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "CareStay_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "Doctor" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CareOccupancy" (
    "bedId" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "stayId" INTEGER NOT NULL,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CareOccupancy_bedId_fkey" FOREIGN KEY ("bedId") REFERENCES "CareBed" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "CareOccupancy_stayId_fkey" FOREIGN KEY ("stayId") REFERENCES "CareStay" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CareEvent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "stayId" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "note" TEXT,
    "data" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CareEvent_stayId_fkey" FOREIGN KEY ("stayId") REFERENCES "CareStay" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "CareWard_name_key" ON "CareWard"("name");

-- CreateIndex
CREATE UNIQUE INDEX "CareBed_wardId_label_key" ON "CareBed"("wardId", "label");

-- CreateIndex
CREATE INDEX "CareStay_patientId_arrivedAt_idx" ON "CareStay"("patientId", "arrivedAt");

-- CreateIndex
CREATE INDEX "CareStay_doctorId_status_idx" ON "CareStay"("doctorId", "status");

-- CreateIndex
CREATE INDEX "CareStay_source_status_idx" ON "CareStay"("source", "status");

-- CreateIndex
CREATE UNIQUE INDEX "CareOccupancy_stayId_key" ON "CareOccupancy"("stayId");

-- CreateIndex
CREATE INDEX "CareEvent_stayId_id_idx" ON "CareEvent"("stayId", "id");
-- A patient can have only one open episode across emergency and inpatient care.
CREATE UNIQUE INDEX "CareStay_one_open_patient" ON "CareStay"("patientId") WHERE "endedAt" IS NULL;

COMMIT;

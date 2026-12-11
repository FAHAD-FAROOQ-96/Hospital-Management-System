BEGIN IMMEDIATE;

-- CreateTable
CREATE TABLE "OperatingTheatre" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true
);

-- CreateTable
CREATE TABLE "TheatreCase" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "theatreId" INTEGER NOT NULL,
    "patientId" INTEGER NOT NULL,
    "appointmentId" INTEGER,
    "careStayId" INTEGER,
    "surgeonId" INTEGER NOT NULL,
    "anaesthetistId" INTEGER,
    "nurseId" TEXT NOT NULL,
    "procedure" TEXT NOT NULL,
    "priority" TEXT NOT NULL,
    "startsAt" DATETIME NOT NULL,
    "endsAt" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" DATETIME,
    "recoveryAt" DATETIME,
    "completedAt" DATETIME,
    CHECK (("appointmentId" IS NULL) <> ("careStayId" IS NULL)),
    CHECK ("endsAt" > "startsAt"),
    CHECK ("anaesthetistId" IS NULL OR "anaesthetistId" <> "surgeonId"),
    CHECK ("status" IN ('SCHEDULED', 'PREPARED', 'IN_PROGRESS', 'RECOVERY', 'COMPLETED', 'CANCELLED')),
    CONSTRAINT "TheatreCase_theatreId_fkey" FOREIGN KEY ("theatreId") REFERENCES "OperatingTheatre" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "TheatreCase_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "TheatreCase_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "TheatreCase_careStayId_fkey" FOREIGN KEY ("careStayId") REFERENCES "CareStay" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "TheatreCase_surgeonId_fkey" FOREIGN KEY ("surgeonId") REFERENCES "Doctor" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "TheatreCase_anaesthetistId_fkey" FOREIGN KEY ("anaesthetistId") REFERENCES "Doctor" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "TheatreCase_nurseId_fkey" FOREIGN KEY ("nurseId") REFERENCES "user" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TheatreEvent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "caseId" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "recordedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "details" TEXT NOT NULL,
    CONSTRAINT "TheatreEvent_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "TheatreCase" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "OperatingTheatre_name_key" ON "OperatingTheatre"("name");

-- CreateIndex
CREATE INDEX "TheatreCase_theatreId_startsAt_idx" ON "TheatreCase"("theatreId", "startsAt");

-- CreateIndex
CREATE INDEX "TheatreCase_patientId_startsAt_idx" ON "TheatreCase"("patientId", "startsAt");

-- CreateIndex
CREATE INDEX "TheatreCase_surgeonId_startsAt_idx" ON "TheatreCase"("surgeonId", "startsAt");

-- CreateIndex
CREATE INDEX "TheatreCase_anaesthetistId_startsAt_idx" ON "TheatreCase"("anaesthetistId", "startsAt");

-- CreateIndex
CREATE INDEX "TheatreCase_nurseId_startsAt_idx" ON "TheatreCase"("nurseId", "startsAt");

-- CreateIndex
CREATE INDEX "TheatreCase_appointmentId_status_idx" ON "TheatreCase"("appointmentId", "status");

-- CreateIndex
CREATE INDEX "TheatreCase_careStayId_status_idx" ON "TheatreCase"("careStayId", "status");

-- CreateIndex
CREATE INDEX "TheatreEvent_caseId_id_idx" ON "TheatreEvent"("caseId", "id");

CREATE TRIGGER "TheatreCase_same_patient"
BEFORE INSERT ON "TheatreCase"
WHEN NOT (
    EXISTS (SELECT 1 FROM "Appointment" WHERE "id" = NEW."appointmentId" AND "patientId" = NEW."patientId")
    OR EXISTS (SELECT 1 FROM "CareStay" WHERE "id" = NEW."careStayId" AND "patientId" = NEW."patientId")
)
BEGIN
    SELECT RAISE(ABORT, 'Theatre case must match the encounter patient');
END;

CREATE TRIGGER "TheatreCase_encounter_immutable"
BEFORE UPDATE OF "appointmentId", "careStayId", "patientId" ON "TheatreCase"
WHEN NEW."appointmentId" IS NOT OLD."appointmentId" OR NEW."careStayId" IS NOT OLD."careStayId" OR NEW."patientId" IS NOT OLD."patientId"
BEGIN
    SELECT RAISE(ABORT, 'Theatre case encounter is immutable');
END;

CREATE TRIGGER "TheatreEvent_no_update"
BEFORE UPDATE ON "TheatreEvent"
BEGIN
    SELECT RAISE(ABORT, 'Perioperative entries are append-only');
END;

CREATE TRIGGER "TheatreEvent_no_delete"
BEFORE DELETE ON "TheatreEvent"
BEGIN
    SELECT RAISE(ABORT, 'Perioperative entries are append-only');
END;

COMMIT;

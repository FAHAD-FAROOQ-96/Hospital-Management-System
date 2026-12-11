BEGIN IMMEDIATE;

-- CreateTable
CREATE TABLE "MaternityCase" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "patientId" INTEGER NOT NULL,
    "doctorId" INTEGER NOT NULL,
    "nurseId" TEXT NOT NULL,
    "appointmentId" INTEGER,
    "intakeStayId" INTEGER,
    "labourStayId" INTEGER,
    "dueOn" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ANTENATAL',
    "openedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "labourAt" DATETIME,
    "deliveredAt" DATETIME,
    "closedAt" DATETIME,
    CHECK (("appointmentId" IS NULL) <> ("intakeStayId" IS NULL)),
    CHECK ("status" IN ('ANTENATAL', 'LABOUR', 'POSTNATAL', 'CLOSED')),
    CHECK (("closedAt" IS NOT NULL) = ("status" = 'CLOSED')),
    CHECK (("labourAt" IS NULL) = ("labourStayId" IS NULL)),
    CHECK ("deliveredAt" IS NULL OR ("labourAt" IS NOT NULL AND "deliveredAt" >= "labourAt")),
    CONSTRAINT "MaternityCase_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "MaternityCase_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "Doctor" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "MaternityCase_nurseId_fkey" FOREIGN KEY ("nurseId") REFERENCES "user" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "MaternityCase_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "MaternityCase_intakeStayId_fkey" FOREIGN KEY ("intakeStayId") REFERENCES "CareStay" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "MaternityCase_labourStayId_fkey" FOREIGN KEY ("labourStayId") REFERENCES "CareStay" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MaternityBirth" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "caseId" INTEGER NOT NULL,
    "sequence" INTEGER NOT NULL,
    "newbornId" INTEGER,
    "firstName" TEXT,
    "lastName" TEXT,
    "birthAt" DATETIME NOT NULL,
    "outcome" TEXT NOT NULL,
    "sex" TEXT NOT NULL,
    "weightGrams" INTEGER,
    "note" TEXT,
    CHECK ("sequence" > 0),
    CHECK (("outcome" = 'LIVE_BIRTH' AND "newbornId" IS NOT NULL AND "firstName" IS NOT NULL AND "lastName" IS NOT NULL) OR
           ("outcome" = 'STILLBIRTH' AND "newbornId" IS NULL AND "firstName" IS NULL AND "lastName" IS NULL)),
    CONSTRAINT "MaternityBirth_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "MaternityCase" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "MaternityBirth_newbornId_fkey" FOREIGN KEY ("newbornId") REFERENCES "Patient" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MaternityEntry" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "caseId" INTEGER NOT NULL,
    "birthId" INTEGER,
    "kind" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "recordedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "details" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    CONSTRAINT "MaternityEntry_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "MaternityCase" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "MaternityEntry_birthId_fkey" FOREIGN KEY ("birthId") REFERENCES "MaternityBirth" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "MaternityCase_patientId_openedAt_idx" ON "MaternityCase"("patientId", "openedAt");

-- CreateIndex
CREATE INDEX "MaternityCase_doctorId_status_idx" ON "MaternityCase"("doctorId", "status");

-- CreateIndex
CREATE INDEX "MaternityCase_nurseId_status_idx" ON "MaternityCase"("nurseId", "status");

-- CreateIndex
CREATE INDEX "MaternityCase_appointmentId_idx" ON "MaternityCase"("appointmentId");

-- CreateIndex
CREATE INDEX "MaternityCase_intakeStayId_idx" ON "MaternityCase"("intakeStayId");

-- CreateIndex
CREATE INDEX "MaternityCase_labourStayId_status_idx" ON "MaternityCase"("labourStayId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "MaternityBirth_newbornId_key" ON "MaternityBirth"("newbornId");

-- CreateIndex
CREATE UNIQUE INDEX "MaternityBirth_caseId_sequence_key" ON "MaternityBirth"("caseId", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "MaternityEntry_requestKey_key" ON "MaternityEntry"("requestKey");

-- CreateIndex
CREATE INDEX "MaternityEntry_caseId_id_idx" ON "MaternityEntry"("caseId", "id");

-- CreateIndex
CREATE INDEX "MaternityEntry_birthId_idx" ON "MaternityEntry"("birthId");

CREATE UNIQUE INDEX "MaternityCase_one_open_per_patient" ON "MaternityCase"("patientId") WHERE "closedAt" IS NULL;

CREATE TRIGGER "MaternityCase_intake_same_patient"
BEFORE INSERT ON "MaternityCase"
WHEN NOT (EXISTS (SELECT 1 FROM "Appointment" WHERE "id" = NEW."appointmentId" AND "patientId" = NEW."patientId") OR
          EXISTS (SELECT 1 FROM "CareStay" WHERE "id" = NEW."intakeStayId" AND "patientId" = NEW."patientId"))
BEGIN
    SELECT RAISE(ABORT, 'Maternity intake must match the case patient');
END;

CREATE TRIGGER "MaternityCase_labour_same_patient"
BEFORE UPDATE OF "labourStayId" ON "MaternityCase"
WHEN NEW."labourStayId" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "CareStay" WHERE "id" = NEW."labourStayId" AND "patientId" = NEW."patientId"
)
BEGIN
    SELECT RAISE(ABORT, 'Labour admission must match the case patient');
END;

CREATE TRIGGER "MaternityEntry_same_case"
BEFORE INSERT ON "MaternityEntry"
WHEN NEW."birthId" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "MaternityBirth" WHERE "id" = NEW."birthId" AND "caseId" = NEW."caseId" AND "newbornId" IS NOT NULL
)
BEGIN
    SELECT RAISE(ABORT, 'Newborn entry must match the maternity case');
END;

CREATE TRIGGER "MaternityEntry_no_update"
BEFORE UPDATE ON "MaternityEntry"
BEGIN
    SELECT RAISE(ABORT, 'Maternity entries are append-only');
END;

CREATE TRIGGER "MaternityEntry_no_delete"
BEFORE DELETE ON "MaternityEntry"
BEGIN
    SELECT RAISE(ABORT, 'Maternity entries are append-only');
END;

CREATE TRIGGER "MaternityBirth_no_update"
BEFORE UPDATE ON "MaternityBirth"
BEGIN
    SELECT RAISE(ABORT, 'Signed birth records are append-only');
END;

CREATE TRIGGER "MaternityBirth_no_delete"
BEFORE DELETE ON "MaternityBirth"
BEGIN
    SELECT RAISE(ABORT, 'Signed birth records are append-only');
END;

COMMIT;

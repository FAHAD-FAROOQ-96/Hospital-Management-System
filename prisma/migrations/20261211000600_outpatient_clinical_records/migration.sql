BEGIN IMMEDIATE;

-- CreateTable
CREATE TABLE "OutpatientVital" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "appointmentId" INTEGER NOT NULL,
    "recordedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "actorRole" TEXT NOT NULL,
    "temperature" REAL,
    "pulse" INTEGER,
    "respiration" INTEGER,
    "spo2" REAL,
    "systolic" INTEGER,
    "diastolic" INTEGER,
    "heightCm" REAL,
    "weightKg" REAL,
    "requestKey" TEXT NOT NULL,
    "replacesId" INTEGER,
    "correctionReason" TEXT,
    CHECK (("replacesId" IS NULL) = ("correctionReason" IS NULL)),
    CONSTRAINT "OutpatientVital_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "OutpatientVital_replacesId_fkey" FOREIGN KEY ("replacesId") REFERENCES "OutpatientVital" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PatientAllergy" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "patientId" INTEGER NOT NULL,
    "appointmentId" INTEGER NOT NULL,
    "substance" TEXT NOT NULL,
    "substanceKey" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "reaction" TEXT,
    "severity" TEXT NOT NULL,
    "recordedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    CONSTRAINT "PatientAllergy_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PatientAllergy_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PatientAllergyResolution" (
    "allergyId" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "appointmentId" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "resolvedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    CONSTRAINT "PatientAllergyResolution_allergyId_fkey" FOREIGN KEY ("allergyId") REFERENCES "PatientAllergy" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PatientAllergyResolution_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "OutpatientNote" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "appointmentId" INTEGER NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "subjective" TEXT NOT NULL,
    "objective" TEXT NOT NULL,
    "assessment" TEXT NOT NULL,
    "plan" TEXT NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    "authorId" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "signedAt" DATETIME,
    "signedById" TEXT,
    "signedByName" TEXT,
    CHECK (("signedAt" IS NULL) = ("signedById" IS NULL) AND ("signedAt" IS NULL) = ("signedByName" IS NULL)),
    CONSTRAINT "OutpatientNote_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "OutpatientNoteAmendment" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "noteId" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "signedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "signerId" TEXT NOT NULL,
    "signerName" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    CONSTRAINT "OutpatientNoteAmendment_noteId_fkey" FOREIGN KEY ("noteId") REFERENCES "OutpatientNote" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "OutpatientVital_requestKey_key" ON "OutpatientVital"("requestKey");

-- CreateIndex
CREATE UNIQUE INDEX "OutpatientVital_replacesId_key" ON "OutpatientVital"("replacesId");

-- CreateIndex
CREATE INDEX "OutpatientVital_appointmentId_id_idx" ON "OutpatientVital"("appointmentId", "id");

-- CreateIndex
CREATE INDEX "PatientAllergy_patientId_substanceKey_category_idx" ON "PatientAllergy"("patientId", "substanceKey", "category");

-- CreateIndex
CREATE UNIQUE INDEX "OutpatientNote_appointmentId_key" ON "OutpatientNote"("appointmentId");

-- CreateIndex
CREATE UNIQUE INDEX "OutpatientNoteAmendment_requestKey_key" ON "OutpatientNoteAmendment"("requestKey");

-- CreateIndex
CREATE INDEX "OutpatientNoteAmendment_noteId_id_idx" ON "OutpatientNoteAmendment"("noteId", "id");

CREATE TRIGGER "OutpatientNote_signed_no_update"
BEFORE UPDATE ON "OutpatientNote" WHEN OLD."signedAt" IS NOT NULL
BEGIN
    SELECT RAISE(ABORT, 'Signed encounter notes are immutable');
END;

CREATE TRIGGER "OutpatientNote_signed_no_delete"
BEFORE DELETE ON "OutpatientNote" WHEN OLD."signedAt" IS NOT NULL
BEGIN
    SELECT RAISE(ABORT, 'Signed encounter notes are immutable');
END;

CREATE TRIGGER "OutpatientNoteAmendment_signed_parent"
BEFORE INSERT ON "OutpatientNoteAmendment" WHEN NOT EXISTS (
    SELECT 1 FROM "OutpatientNote" WHERE "id" = NEW."noteId" AND "signedAt" IS NOT NULL
)
BEGIN
    SELECT RAISE(ABORT, 'Amendments require a signed encounter note');
END;

CREATE TRIGGER "OutpatientNoteAmendment_no_update"
BEFORE UPDATE ON "OutpatientNoteAmendment"
BEGIN
    SELECT RAISE(ABORT, 'Signed amendments are immutable');
END;

CREATE TRIGGER "OutpatientNoteAmendment_no_delete"
BEFORE DELETE ON "OutpatientNoteAmendment"
BEGIN
    SELECT RAISE(ABORT, 'Signed amendments are immutable');
END;

CREATE TRIGGER "OutpatientVital_correction_same_encounter"
BEFORE INSERT ON "OutpatientVital" WHEN NEW."replacesId" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "OutpatientVital" WHERE "id" = NEW."replacesId" AND "appointmentId" = NEW."appointmentId"
)
BEGIN
    SELECT RAISE(ABORT, 'Vital corrections must reference the same encounter');
END;

CREATE TRIGGER "PatientAllergy_same_patient"
BEFORE INSERT ON "PatientAllergy" WHEN NOT EXISTS (
    SELECT 1 FROM "Appointment" WHERE "id" = NEW."appointmentId" AND "patientId" = NEW."patientId"
)
BEGIN
    SELECT RAISE(ABORT, 'The allergy must match the encounter patient');
END;

CREATE TRIGGER "PatientAllergyResolution_same_patient"
BEFORE INSERT ON "PatientAllergyResolution" WHEN NOT EXISTS (
    SELECT 1 FROM "PatientAllergy" allergy JOIN "Appointment" visit ON visit."patientId" = allergy."patientId"
    WHERE allergy."id" = NEW."allergyId" AND visit."id" = NEW."appointmentId"
)
BEGIN
    SELECT RAISE(ABORT, 'Allergy resolution must match the encounter patient');
END;

COMMIT;

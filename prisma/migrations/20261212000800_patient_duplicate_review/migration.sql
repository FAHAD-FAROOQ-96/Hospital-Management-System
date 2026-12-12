CREATE TABLE "PatientMerge" (
    "sourceId" INTEGER NOT NULL PRIMARY KEY,
    "targetId" INTEGER NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "snapshot" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" DATETIME,
    CONSTRAINT "PatientMerge_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PatientMerge_targetId_fkey" FOREIGN KEY ("targetId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CHECK ("sourceId" <> "targetId" AND length(trim("reason")) > 0)
);
CREATE UNIQUE INDEX "PatientMerge_requestKey_key" ON "PatientMerge"("requestKey");
CREATE INDEX "PatientMerge_targetId_idx" ON "PatientMerge"("targetId");

CREATE TABLE "PatientDuplicateDismissal" (
    "lowerId" INTEGER NOT NULL,
    "higherId" INTEGER NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("lowerId", "higherId"),
    CONSTRAINT "PatientDuplicateDismissal_lowerId_fkey" FOREIGN KEY ("lowerId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PatientDuplicateDismissal_higherId_fkey" FOREIGN KEY ("higherId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CHECK ("lowerId" < "higherId" AND length(trim("reason")) > 0)
);
CREATE INDEX "PatientDuplicateDismissal_higherId_idx" ON "PatientDuplicateDismissal"("higherId");

CREATE TRIGGER "PatientMerge_active_target" BEFORE INSERT ON "PatientMerge"
WHEN NEW."completedAt" IS NOT NULL OR EXISTS (SELECT 1 FROM "PatientMerge" WHERE "sourceId" = NEW."targetId")
BEGIN SELECT RAISE(ABORT, 'A merge requires an active target'); END;

CREATE TRIGGER "PatientMerge_complete_once" BEFORE UPDATE ON "PatientMerge"
WHEN OLD."completedAt" IS NOT NULL OR NEW."completedAt" IS NULL
  OR NEW."sourceId" IS NOT OLD."sourceId" OR NEW."targetId" IS NOT OLD."targetId"
  OR NEW."actorId" IS NOT OLD."actorId" OR NEW."actorName" IS NOT OLD."actorName"
  OR NEW."reason" IS NOT OLD."reason" OR NEW."snapshot" IS NOT OLD."snapshot"
  OR NEW."requestKey" IS NOT OLD."requestKey" OR NEW."createdAt" IS NOT OLD."createdAt"
  OR EXISTS (SELECT 1 FROM "Appointment" WHERE "patientId" = OLD."sourceId")
  OR EXISTS (SELECT 1 FROM "Prescription" WHERE "patientId" = OLD."sourceId")
  OR EXISTS (SELECT 1 FROM "MedicineRequest" WHERE "patientId" = OLD."sourceId")
  OR EXISTS (SELECT 1 FROM "TestRequest" WHERE "patientId" = OLD."sourceId")
  OR EXISTS (SELECT 1 FROM "LabTestRequest" WHERE "patientId" = OLD."sourceId")
  OR EXISTS (SELECT 1 FROM "CareStay" WHERE "patientId" = OLD."sourceId")
  OR EXISTS (SELECT 1 FROM "PayerCoverage" WHERE "patientId" = OLD."sourceId")
  OR EXISTS (SELECT 1 FROM "PatientAllergy" WHERE "patientId" = OLD."sourceId")
  OR EXISTS (SELECT 1 FROM "TheatreCase" WHERE "patientId" = OLD."sourceId")
  OR EXISTS (SELECT 1 FROM "MaternityCase" WHERE "patientId" = OLD."sourceId")
  OR EXISTS (SELECT 1 FROM "MaternityBirth" WHERE "newbornId" = OLD."sourceId")
  OR EXISTS (SELECT 1 FROM "BloodRequest" WHERE "patientId" = OLD."sourceId")
BEGIN SELECT RAISE(ABORT, 'A merge can only be finalized after moving patient links'); END;

CREATE TRIGGER "PatientMerge_keep" BEFORE DELETE ON "PatientMerge"
BEGIN SELECT RAISE(ABORT, 'Patient merge history is retained'); END;

CREATE TRIGGER "PatientDuplicateDismissal_immutable" BEFORE UPDATE ON "PatientDuplicateDismissal"
BEGIN SELECT RAISE(ABORT, 'Duplicate review decisions are retained'); END;

CREATE TRIGGER "PatientDuplicateDismissal_keep" BEFORE DELETE ON "PatientDuplicateDismissal"
BEGIN SELECT RAISE(ABORT, 'Duplicate review decisions are retained'); END;

CREATE TRIGGER "Patient_merged_immutable" BEFORE UPDATE ON "Patient"
WHEN EXISTS (SELECT 1 FROM "PatientMerge" WHERE "sourceId" = OLD."id" AND "completedAt" IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'Merged patient profiles are retained'); END;

-- Permit changes to identity links during the audited transaction. Signed content stays immutable.
DROP TRIGGER "TheatreCase_encounter_immutable";
CREATE TRIGGER "TheatreCase_encounter_immutable" BEFORE UPDATE OF "appointmentId", "careStayId", "patientId" ON "TheatreCase"
WHEN NEW."appointmentId" IS NOT OLD."appointmentId" OR NEW."careStayId" IS NOT OLD."careStayId"
  OR (NEW."patientId" IS NOT OLD."patientId" AND NOT (
    EXISTS (SELECT 1 FROM "PatientMerge" WHERE "sourceId" = OLD."patientId" AND "targetId" = NEW."patientId" AND "completedAt" IS NULL)
    AND (EXISTS (SELECT 1 FROM "Appointment" WHERE "id" = NEW."appointmentId" AND "patientId" = NEW."patientId")
      OR EXISTS (SELECT 1 FROM "CareStay" WHERE "id" = NEW."careStayId" AND "patientId" = NEW."patientId"))
  ))
BEGIN SELECT RAISE(ABORT, 'Theatre case encounter is immutable'); END;

DROP TRIGGER "MaternityBirth_no_update";
CREATE TRIGGER "MaternityBirth_no_update" BEFORE UPDATE ON "MaternityBirth"
WHEN NOT EXISTS (SELECT 1 FROM "PatientMerge" WHERE "sourceId" = OLD."newbornId" AND "targetId" = NEW."newbornId" AND "completedAt" IS NULL)
  OR NEW."id" IS NOT OLD."id"
  OR NEW."caseId" IS NOT OLD."caseId"
  OR NEW."sequence" IS NOT OLD."sequence"
  OR NEW."firstName" IS NOT OLD."firstName"
  OR NEW."lastName" IS NOT OLD."lastName"
  OR NEW."birthAt" IS NOT OLD."birthAt"
  OR NEW."outcome" IS NOT OLD."outcome"
  OR NEW."sex" IS NOT OLD."sex"
  OR NEW."weightGrams" IS NOT OLD."weightGrams"
  OR NEW."note" IS NOT OLD."note"
BEGIN SELECT RAISE(ABORT, 'Signed birth records are append-only'); END;

CREATE TRIGGER "Appointment_merged_patient_insert" BEFORE INSERT ON "Appointment"
WHEN EXISTS (SELECT 1 FROM "PatientMerge" WHERE "sourceId" = NEW."patientId")
BEGIN SELECT RAISE(ABORT, 'Use the surviving patient record'); END;

CREATE TRIGGER "Appointment_merged_patient_update" BEFORE UPDATE OF "patientId" ON "Appointment"
WHEN EXISTS (SELECT 1 FROM "PatientMerge" WHERE "sourceId" = NEW."patientId")
BEGIN SELECT RAISE(ABORT, 'Use the surviving patient record'); END;

CREATE TRIGGER "Prescription_merged_patient_insert" BEFORE INSERT ON "Prescription"
WHEN EXISTS (SELECT 1 FROM "PatientMerge" WHERE "sourceId" = NEW."patientId")
BEGIN SELECT RAISE(ABORT, 'Use the surviving patient record'); END;

CREATE TRIGGER "Prescription_merged_patient_update" BEFORE UPDATE OF "patientId" ON "Prescription"
WHEN EXISTS (SELECT 1 FROM "PatientMerge" WHERE "sourceId" = NEW."patientId")
BEGIN SELECT RAISE(ABORT, 'Use the surviving patient record'); END;

CREATE TRIGGER "MedicineRequest_merged_patient_insert" BEFORE INSERT ON "MedicineRequest"
WHEN EXISTS (SELECT 1 FROM "PatientMerge" WHERE "sourceId" = NEW."patientId")
BEGIN SELECT RAISE(ABORT, 'Use the surviving patient record'); END;

CREATE TRIGGER "MedicineRequest_merged_patient_update" BEFORE UPDATE OF "patientId" ON "MedicineRequest"
WHEN EXISTS (SELECT 1 FROM "PatientMerge" WHERE "sourceId" = NEW."patientId")
BEGIN SELECT RAISE(ABORT, 'Use the surviving patient record'); END;

CREATE TRIGGER "TestRequest_merged_patient_insert" BEFORE INSERT ON "TestRequest"
WHEN EXISTS (SELECT 1 FROM "PatientMerge" WHERE "sourceId" = NEW."patientId")
BEGIN SELECT RAISE(ABORT, 'Use the surviving patient record'); END;

CREATE TRIGGER "TestRequest_merged_patient_update" BEFORE UPDATE OF "patientId" ON "TestRequest"
WHEN EXISTS (SELECT 1 FROM "PatientMerge" WHERE "sourceId" = NEW."patientId")
BEGIN SELECT RAISE(ABORT, 'Use the surviving patient record'); END;

CREATE TRIGGER "LabTestRequest_merged_patient_insert" BEFORE INSERT ON "LabTestRequest"
WHEN EXISTS (SELECT 1 FROM "PatientMerge" WHERE "sourceId" = NEW."patientId")
BEGIN SELECT RAISE(ABORT, 'Use the surviving patient record'); END;

CREATE TRIGGER "LabTestRequest_merged_patient_update" BEFORE UPDATE OF "patientId" ON "LabTestRequest"
WHEN EXISTS (SELECT 1 FROM "PatientMerge" WHERE "sourceId" = NEW."patientId")
BEGIN SELECT RAISE(ABORT, 'Use the surviving patient record'); END;

CREATE TRIGGER "CareStay_merged_patient_insert" BEFORE INSERT ON "CareStay"
WHEN EXISTS (SELECT 1 FROM "PatientMerge" WHERE "sourceId" = NEW."patientId")
BEGIN SELECT RAISE(ABORT, 'Use the surviving patient record'); END;

CREATE TRIGGER "CareStay_merged_patient_update" BEFORE UPDATE OF "patientId" ON "CareStay"
WHEN EXISTS (SELECT 1 FROM "PatientMerge" WHERE "sourceId" = NEW."patientId")
BEGIN SELECT RAISE(ABORT, 'Use the surviving patient record'); END;

CREATE TRIGGER "PayerCoverage_merged_patient_insert" BEFORE INSERT ON "PayerCoverage"
WHEN EXISTS (SELECT 1 FROM "PatientMerge" WHERE "sourceId" = NEW."patientId")
BEGIN SELECT RAISE(ABORT, 'Use the surviving patient record'); END;

CREATE TRIGGER "PayerCoverage_merged_patient_update" BEFORE UPDATE OF "patientId" ON "PayerCoverage"
WHEN EXISTS (SELECT 1 FROM "PatientMerge" WHERE "sourceId" = NEW."patientId")
BEGIN SELECT RAISE(ABORT, 'Use the surviving patient record'); END;

CREATE TRIGGER "PatientAllergy_merged_patient_insert" BEFORE INSERT ON "PatientAllergy"
WHEN EXISTS (SELECT 1 FROM "PatientMerge" WHERE "sourceId" = NEW."patientId")
BEGIN SELECT RAISE(ABORT, 'Use the surviving patient record'); END;

CREATE TRIGGER "PatientAllergy_merged_patient_update" BEFORE UPDATE OF "patientId" ON "PatientAllergy"
WHEN EXISTS (SELECT 1 FROM "PatientMerge" WHERE "sourceId" = NEW."patientId")
BEGIN SELECT RAISE(ABORT, 'Use the surviving patient record'); END;

CREATE TRIGGER "TheatreCase_merged_patient_insert" BEFORE INSERT ON "TheatreCase"
WHEN EXISTS (SELECT 1 FROM "PatientMerge" WHERE "sourceId" = NEW."patientId")
BEGIN SELECT RAISE(ABORT, 'Use the surviving patient record'); END;

CREATE TRIGGER "TheatreCase_merged_patient_update" BEFORE UPDATE OF "patientId" ON "TheatreCase"
WHEN EXISTS (SELECT 1 FROM "PatientMerge" WHERE "sourceId" = NEW."patientId")
BEGIN SELECT RAISE(ABORT, 'Use the surviving patient record'); END;

CREATE TRIGGER "MaternityCase_merged_patient_insert" BEFORE INSERT ON "MaternityCase"
WHEN EXISTS (SELECT 1 FROM "PatientMerge" WHERE "sourceId" = NEW."patientId")
BEGIN SELECT RAISE(ABORT, 'Use the surviving patient record'); END;

CREATE TRIGGER "MaternityCase_merged_patient_update" BEFORE UPDATE OF "patientId" ON "MaternityCase"
WHEN EXISTS (SELECT 1 FROM "PatientMerge" WHERE "sourceId" = NEW."patientId")
BEGIN SELECT RAISE(ABORT, 'Use the surviving patient record'); END;

CREATE TRIGGER "MaternityBirth_merged_patient_insert" BEFORE INSERT ON "MaternityBirth"
WHEN EXISTS (SELECT 1 FROM "PatientMerge" WHERE "sourceId" = NEW."newbornId")
BEGIN SELECT RAISE(ABORT, 'Use the surviving patient record'); END;

CREATE TRIGGER "MaternityBirth_merged_patient_update" BEFORE UPDATE OF "newbornId" ON "MaternityBirth"
WHEN EXISTS (SELECT 1 FROM "PatientMerge" WHERE "sourceId" = NEW."newbornId")
BEGIN SELECT RAISE(ABORT, 'Use the surviving patient record'); END;

CREATE TRIGGER "BloodRequest_merged_patient_insert" BEFORE INSERT ON "BloodRequest"
WHEN EXISTS (SELECT 1 FROM "PatientMerge" WHERE "sourceId" = NEW."patientId")
BEGIN SELECT RAISE(ABORT, 'Use the surviving patient record'); END;

CREATE TRIGGER "BloodRequest_merged_patient_update" BEFORE UPDATE OF "patientId" ON "BloodRequest"
WHEN EXISTS (SELECT 1 FROM "PatientMerge" WHERE "sourceId" = NEW."patientId")
BEGIN SELECT RAISE(ABORT, 'Use the surviving patient record'); END;

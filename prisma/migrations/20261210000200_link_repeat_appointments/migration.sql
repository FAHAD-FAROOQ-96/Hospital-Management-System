BEGIN IMMEDIATE;

ALTER TABLE "Patient" ADD COLUMN "cnic" TEXT;
DROP INDEX "Appointment_phone_key";

-- Preserve existing links. For older visits, the prescription is the primary
-- evidence of the patient and doctor who actually took part in the visit.
UPDATE "Appointment" AS a
SET "patientId" = COALESCE(a."patientId", p."patientId"),
    "doctorId" = COALESCE(a."doctorId", p."doctorId")
FROM "Prescription" AS p
WHERE p."appointmentId" = a."id"
  AND (a."patientId" IS NULL OR a."doctorId" IS NULL);

-- Where there is no prescription, reuse the patient from legacy requests
-- only when every request for the appointment agrees on the patient.
WITH request_patients AS (
    SELECT "appointmentId", "patientId" FROM "MedicineRequest"
    UNION
    SELECT "appointmentId", "patientId" FROM "TestRequest"
), unique_links AS (
    SELECT "appointmentId", MIN("patientId") AS "patientId"
    FROM request_patients
    WHERE "patientId" IS NOT NULL
    GROUP BY "appointmentId"
    HAVING COUNT(*) = 1
)
UPDATE "Appointment" AS a
SET "patientId" = links."patientId"
FROM unique_links AS links
WHERE a."id" = links."appointmentId" AND a."patientId" IS NULL;

-- Give remaining visits their own patient records. A shared phone or an
-- ambiguous legacy CNIC is insufficient evidence for merging medical records.
CREATE TEMP TABLE "_appointment_patient_links" (
    "appointmentId" INTEGER PRIMARY KEY,
    "patientId" INTEGER NOT NULL UNIQUE
);

INSERT INTO "_appointment_patient_links" ("appointmentId", "patientId")
SELECT "id", ROW_NUMBER() OVER (ORDER BY "id") + MAX(
    COALESCE((SELECT MAX("id") FROM "Patient"), 0),
    COALESCE((SELECT "seq" FROM "sqlite_sequence" WHERE "name" = 'Patient'), 0)
)
FROM "Appointment"
WHERE "patientId" IS NULL;

INSERT INTO "Patient" ("id")
SELECT "patientId" FROM "_appointment_patient_links" ORDER BY "patientId";

UPDATE "Appointment" AS a
SET "patientId" = links."patientId"
FROM "_appointment_patient_links" AS links
WHERE a."id" = links."appointmentId";

DROP TABLE "_appointment_patient_links";

-- Register identifiers only when they identify exactly one patient and
-- that patient has exactly one distinct valid identifier in their visits.
WITH normalized AS (
    SELECT DISTINCT "patientId", REPLACE(REPLACE(TRIM("cnic"), '-', ''), ' ', '') AS "cnic"
    FROM "Appointment"
), valid AS (
    SELECT "patientId", "cnic" FROM normalized
    WHERE LENGTH("cnic") = 13 AND "cnic" NOT GLOB '*[^0-9]*'
), candidates AS (
    SELECT "patientId", "cnic",
           COUNT(*) OVER (PARTITION BY "patientId") AS "identifiers",
           COUNT(*) OVER (PARTITION BY "cnic") AS "patients"
    FROM valid
)
UPDATE "Patient" AS p
SET "cnic" = candidates."cnic"
FROM candidates
WHERE p."id" = candidates."patientId"
  AND candidates."identifiers" = 1 AND candidates."patients" = 1;

CREATE UNIQUE INDEX "Patient_cnic_key" ON "Patient"("cnic");

COMMIT;

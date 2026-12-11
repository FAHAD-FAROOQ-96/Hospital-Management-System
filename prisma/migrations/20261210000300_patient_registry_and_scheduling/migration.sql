BEGIN IMMEDIATE;

ALTER TABLE "Patient" ADD COLUMN "firstName" TEXT;
ALTER TABLE "Patient" ADD COLUMN "lastName" TEXT;
ALTER TABLE "Patient" ADD COLUMN "phone" TEXT;
ALTER TABLE "Patient" ADD COLUMN "gender" TEXT;
ALTER TABLE "Patient" ADD COLUMN "dateOfBirth" DATETIME;
ALTER TABLE "Patient" ADD COLUMN "location" TEXT;

WITH latest AS (
    SELECT *, ROW_NUMBER() OVER (PARTITION BY "patientId" ORDER BY "createdAt" DESC, "id" DESC) AS visit_rank
    FROM "Appointment" WHERE "patientId" IS NOT NULL
)
UPDATE "Patient" AS p SET "firstName" = a."firstName", "lastName" = a."lastName",
    "phone" = a."phone", "gender" = a."gender", "location" = a."location"
FROM latest AS a WHERE a."visit_rank" = 1 AND a."patientId" = p."id";

CREATE INDEX "Patient_phone_idx" ON "Patient"("phone");
CREATE INDEX "Appointment_doctorId_appointmentDate_idx" ON "Appointment"("doctorId", "appointmentDate");

CREATE TABLE "DoctorAvailability" (
    "doctorId" INTEGER NOT NULL,
    "weekday" INTEGER NOT NULL,
    "startMinute" INTEGER NOT NULL,
    "endMinute" INTEGER NOT NULL,
    PRIMARY KEY ("doctorId", "weekday"),
    CONSTRAINT "DoctorAvailability_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "Doctor"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "AppointmentEvent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "appointmentId" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "details" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AppointmentEvent_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "AppointmentEvent_appointmentId_createdAt_idx" ON "AppointmentEvent"("appointmentId", "createdAt");

COMMIT;

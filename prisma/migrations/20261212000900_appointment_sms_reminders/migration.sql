CREATE TABLE "AppointmentSmsPreference" (
    "appointmentId" INTEGER NOT NULL PRIMARY KEY,
    "phone" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "revision" INTEGER NOT NULL DEFAULT 1 CHECK ("revision" > 0),
    "enabledBy" TEXT NOT NULL,
    "enabledAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AppointmentSmsPreference_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "AppointmentSms" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "appointmentId" INTEGER NOT NULL,
    "revision" INTEGER NOT NULL CHECK ("revision" > 0),
    "kind" TEXT NOT NULL CHECK ("kind" IN ('REMINDER', 'RESCHEDULED', 'CANCELLED')),
    "phone" TEXT NOT NULL,
    "visitDate" TEXT NOT NULL,
    "visitTime" TEXT NOT NULL,
    "availableAt" DATETIME NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0 CHECK ("attempts" >= 0),
    "attemptedAt" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'QUEUED' CHECK ("status" IN ('QUEUED', 'SENDING', 'ACCEPTED', 'SENT', 'DELIVERED', 'FAILED', 'SUPERSEDED', 'EXPIRED', 'UNKNOWN')),
    "providerSid" TEXT,
    "code" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "AppointmentSms_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "AppointmentSms_providerSid_key" ON "AppointmentSms"("providerSid");
CREATE UNIQUE INDEX "AppointmentSms_appointmentId_revision_kind_key" ON "AppointmentSms"("appointmentId", "revision", "kind");
CREATE INDEX "AppointmentSms_status_availableAt_idx" ON "AppointmentSms"("status", "availableAt");
CREATE INDEX "AppointmentSms_status_attemptedAt_idx" ON "AppointmentSms"("status", "attemptedAt");

CREATE TABLE "AppointmentSmsEvent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "messageId" TEXT NOT NULL,
    "status" TEXT NOT NULL CHECK ("status" IN ('QUEUED', 'SENDING', 'ACCEPTED', 'SENT', 'DELIVERED', 'FAILED', 'SUPERSEDED', 'EXPIRED', 'UNKNOWN')),
    "code" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AppointmentSmsEvent_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "AppointmentSms"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "AppointmentSmsEvent_messageId_id_idx" ON "AppointmentSmsEvent"("messageId", "id");

CREATE TRIGGER "AppointmentSms_keep" BEFORE DELETE ON "AppointmentSms"
BEGIN SELECT RAISE(ABORT, 'Appointment delivery records are retained'); END;

CREATE TRIGGER "AppointmentSms_immutable_snapshot" BEFORE UPDATE ON "AppointmentSms"
WHEN NEW."id" IS NOT OLD."id" OR NEW."appointmentId" IS NOT OLD."appointmentId"
  OR NEW."revision" IS NOT OLD."revision" OR NEW."kind" IS NOT OLD."kind"
  OR NEW."phone" IS NOT OLD."phone" OR NEW."visitDate" IS NOT OLD."visitDate"
  OR NEW."visitTime" IS NOT OLD."visitTime" OR NEW."expiresAt" IS NOT OLD."expiresAt"
  OR NEW."createdAt" IS NOT OLD."createdAt"
  OR (OLD."providerSid" IS NOT NULL AND NEW."providerSid" IS NOT OLD."providerSid")
BEGIN SELECT RAISE(ABORT, 'Appointment message snapshots cannot be rewritten'); END;

CREATE TRIGGER "AppointmentSmsEvent_immutable" BEFORE UPDATE ON "AppointmentSmsEvent"
BEGIN SELECT RAISE(ABORT, 'Appointment delivery events are append-only'); END;

CREATE TRIGGER "AppointmentSmsEvent_keep" BEFORE DELETE ON "AppointmentSmsEvent"
BEGIN SELECT RAISE(ABORT, 'Appointment delivery events are retained'); END;

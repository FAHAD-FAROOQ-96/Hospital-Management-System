-- Reconcile schema additions previously applied outside migration history.
-- Existing installations at this exact schema can mark this migration applied.
BEGIN IMMEDIATE;

ALTER TABLE "User" RENAME TO "_rename_user";
ALTER TABLE "_rename_user" RENAME TO "user";
ALTER TABLE "Session" RENAME TO "_rename_session";
ALTER TABLE "_rename_session" RENAME TO "session";
ALTER TABLE "Account" RENAME TO "_rename_account";
ALTER TABLE "_rename_account" RENAME TO "account";
ALTER TABLE "Verification" RENAME TO "_rename_verification";
ALTER TABLE "_rename_verification" RENAME TO "verification";
DROP INDEX "User_email_key";
DROP INDEX "Session_token_key";

ALTER TABLE "user" ADD COLUMN "role" TEXT;
ALTER TABLE "user" ADD COLUMN "banned" BOOLEAN;
ALTER TABLE "user" ADD COLUMN "banReason" TEXT;
ALTER TABLE "user" ADD COLUMN "banExpires" DATETIME;
ALTER TABLE "user" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'ACTIVE';

ALTER TABLE "Doctor" ADD COLUMN "userId" TEXT CONSTRAINT "Doctor_userId_fkey" REFERENCES "user" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Doctor" ADD COLUMN "name" TEXT;
ALTER TABLE "Doctor" ADD COLUMN "qualification" TEXT;
ALTER TABLE "Doctor" ADD COLUMN "specialization" TEXT;
ALTER TABLE "Doctor" ADD COLUMN "pmcNumber" TEXT;
ALTER TABLE "Doctor" ADD COLUMN "department" TEXT;

ALTER TABLE "Appointment" ADD COLUMN "fee" REAL;
ALTER TABLE "Appointment" ADD COLUMN "patientId" INTEGER CONSTRAINT "Appointment_patientId_fkey" REFERENCES "Patient" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Appointment" ADD COLUMN "doctorId" INTEGER CONSTRAINT "Appointment_doctorId_fkey" REFERENCES "Doctor" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Appointment" ADD COLUMN "appointmentDate" DATETIME;
ALTER TABLE "Appointment" ADD COLUMN "appointmentTime" TEXT;
ALTER TABLE "Appointment" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'SCHEDULED';
ALTER TABLE "Appointment" ADD COLUMN "reason" TEXT;
ALTER TABLE "Appointment" ADD COLUMN "notes" TEXT;
ALTER TABLE "Appointment" ADD COLUMN "createdByUserId" TEXT CONSTRAINT "Appointment_createdByUserId_fkey" REFERENCES "user" ("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Prescription" ADD COLUMN "diagnosis" TEXT;
ALTER TABLE "Prescription" ADD COLUMN "referralTo" TEXT;
ALTER TABLE "Prescription" ADD COLUMN "referralNotes" TEXT;
ALTER TABLE "Prescription" ADD COLUMN "followUp" TEXT;
ALTER TABLE "Prescription" ADD COLUMN "advice" TEXT;

ALTER TABLE "PrescriptionMedicine" ADD COLUMN "route" TEXT;
ALTER TABLE "PrescriptionMedicine" ADD COLUMN "mealTiming" TEXT;

CREATE TABLE "Invitation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "token" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "usedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Invitation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "employee" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "cnic" TEXT NOT NULL,
    "dob" DATETIME,
    "gender" TEXT NOT NULL,
    "empId" TEXT NOT NULL,
    "joiningDate" DATETIME NOT NULL,
    "department" TEXT NOT NULL,
    "designation" TEXT NOT NULL,
    "currentAddress" TEXT NOT NULL,
    "permanentAddress" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "province" TEXT NOT NULL,
    "postalCode" TEXT NOT NULL,
    "createdBy" TEXT,
    "updatedBy" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "employee_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "appointment_fee_settings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "appointmentType" TEXT NOT NULL,
    "fee" REAL NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

CREATE TABLE "laboratory_tests" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "category" TEXT,
    "sampleType" TEXT,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "basePrice" REAL,
    "allowDiscount" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

CREATE TABLE "LabTestRequest" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "prescriptionId" INTEGER NOT NULL,
    "patientId" INTEGER NOT NULL,
    "doctorId" INTEGER NOT NULL,
    "testName" TEXT NOT NULL,
    "priority" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "notes" TEXT,
    "textResult" TEXT,
    "resultNotes" TEXT,
    "remarks" TEXT,
    "referenceRange" TEXT,
    "attachments" TEXT,
    "sampleCollectedAt" DATETIME,
    "resultDate" DATETIME,
    "followUpDate" DATETIME,
    "followUpNotes" TEXT,
    "requestedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "laboratoryTestId" TEXT,
    "basePriceAtRequest" REAL,
    "discountAmount" REAL,
    "discountPercent" REAL,
    "finalPrice" REAL,
    CONSTRAINT "LabTestRequest_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES "Prescription" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "LabTestRequest_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "LabTestRequest_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "Doctor" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "LabTestRequest_laboratoryTestId_fkey" FOREIGN KEY ("laboratoryTestId") REFERENCES "laboratory_tests" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "LabTestResult" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "labTestRequestId" INTEGER NOT NULL,
    "performedBy" TEXT,
    "performedAt" DATETIME,
    "sampleCollectedAt" DATETIME,
    "sampleType" TEXT,
    "comment" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    CONSTRAINT "LabTestResult_labTestRequestId_fkey" FOREIGN KEY ("labTestRequestId") REFERENCES "LabTestRequest" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "LabResultParameter" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "labTestResultId" TEXT NOT NULL,
    "parameterName" TEXT NOT NULL,
    "resultValue" REAL NOT NULL,
    "unit" TEXT NOT NULL,
    "referenceRange" TEXT NOT NULL,
    "flag" TEXT NOT NULL,
    CONSTRAINT "LabResultParameter_labTestResultId_fkey" FOREIGN KEY ("labTestResultId") REFERENCES "LabTestResult" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "test_parameters" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "laboratoryTestId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" TEXT,
    "referenceRange" TEXT,
    "refLow" REAL,
    "refHigh" REAL,
    "resultType" TEXT NOT NULL DEFAULT 'NUMBER',
    "options" TEXT,
    "required" BOOLEAN NOT NULL DEFAULT true,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "test_parameters_laboratoryTestId_fkey" FOREIGN KEY ("laboratoryTestId") REFERENCES "laboratory_tests" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "test_result_values" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "labTestRequestId" INTEGER NOT NULL,
    "parameterId" TEXT NOT NULL,
    "value" TEXT,
    "flag" TEXT,
    "enteredById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "test_result_values_labTestRequestId_fkey" FOREIGN KEY ("labTestRequestId") REFERENCES "LabTestRequest" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "test_result_values_parameterId_fkey" FOREIGN KEY ("parameterId") REFERENCES "test_parameters" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "test_result_values_enteredById_fkey" FOREIGN KEY ("enteredById") REFERENCES "user" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "test_discount_rules" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "percent" REAL NOT NULL,
    "instruction" TEXT NOT NULL,
    "laboratoryTestId" TEXT NOT NULL,
    CONSTRAINT "test_discount_rules_laboratoryTestId_fkey" FOREIGN KEY ("laboratoryTestId") REFERENCES "laboratory_tests" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "Appointment_createdByUserId_idx" ON "Appointment"("createdByUserId");
CREATE INDEX "Appointment_doctorId_idx" ON "Appointment"("doctorId");
CREATE INDEX "Appointment_patientId_idx" ON "Appointment"("patientId");
CREATE UNIQUE INDEX "Doctor_userId_key" ON "Doctor"("userId");
CREATE UNIQUE INDEX "Invitation_token_key" ON "Invitation"("token");
CREATE INDEX "LabTestRequest_doctorId_idx" ON "LabTestRequest"("doctorId");
CREATE INDEX "LabTestRequest_patientId_idx" ON "LabTestRequest"("patientId");
CREATE INDEX "LabTestRequest_prescriptionId_idx" ON "LabTestRequest"("prescriptionId");
CREATE INDEX "LabTestRequest_requestedAt_idx" ON "LabTestRequest"("requestedAt");
CREATE INDEX "LabTestRequest_status_idx" ON "LabTestRequest"("status");
CREATE UNIQUE INDEX "LabTestResult_labTestRequestId_key" ON "LabTestResult"("labTestRequestId");
CREATE INDEX "account_userId_idx" ON "account"("userId");
CREATE UNIQUE INDEX "appointment_fee_settings_appointmentType_key" ON "appointment_fee_settings"("appointmentType");
CREATE UNIQUE INDEX "employee_empId_key" ON "employee"("empId");
CREATE UNIQUE INDEX "employee_userId_key" ON "employee"("userId");
CREATE UNIQUE INDEX "laboratory_tests_code_key" ON "laboratory_tests"("code");
CREATE UNIQUE INDEX "session_token_key" ON "session"("token");
CREATE INDEX "session_userId_idx" ON "session"("userId");
CREATE UNIQUE INDEX "test_result_values_labTestRequestId_parameterId_key" ON "test_result_values"("labTestRequestId", "parameterId");
CREATE UNIQUE INDEX "user_email_key" ON "user"("email");
CREATE INDEX "verification_identifier_idx" ON "verification"("identifier");

COMMIT;

CREATE TABLE "PrescriptionAddendum" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "prescriptionId" INTEGER NOT NULL REFERENCES "Prescription"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "reason" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "signedBy" TEXT NOT NULL,
  "signerName" TEXT NOT NULL,
  "signedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "requestKey" TEXT NOT NULL
);
CREATE UNIQUE INDEX "PrescriptionAddendum_requestKey_key" ON "PrescriptionAddendum"("requestKey");
CREATE INDEX "PrescriptionAddendum_prescriptionId_id_idx" ON "PrescriptionAddendum"("prescriptionId", "id");
CREATE TABLE "SupplyRequestEvent" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "medicineRequestId" INTEGER REFERENCES "MedicineRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "testRequestId" INTEGER REFERENCES "TestRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "status" TEXT NOT NULL CHECK ("status" IN ('APPROVED','REJECTED','COMPLETED')),
  "actorId" TEXT NOT NULL,
  "actorName" TEXT NOT NULL,
  "note" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (("medicineRequestId" IS NULL) <> ("testRequestId" IS NULL))
);
CREATE INDEX "SupplyRequestEvent_medicineRequestId_id_idx" ON "SupplyRequestEvent"("medicineRequestId", "id");
CREATE INDEX "SupplyRequestEvent_testRequestId_id_idx" ON "SupplyRequestEvent"("testRequestId", "id");
CREATE TRIGGER "PrescriptionAddendum_no_update" BEFORE UPDATE ON "PrescriptionAddendum"
BEGIN SELECT RAISE(ABORT, 'Signed prescription addenda are immutable'); END;
CREATE TRIGGER "PrescriptionAddendum_no_delete" BEFORE DELETE ON "PrescriptionAddendum"
BEGIN SELECT RAISE(ABORT, 'Signed prescription addenda are retained'); END;
CREATE TRIGGER "SupplyRequestEvent_no_update" BEFORE UPDATE ON "SupplyRequestEvent"
BEGIN SELECT RAISE(ABORT, 'Request decisions are immutable'); END;
CREATE TRIGGER "SupplyRequestEvent_no_delete" BEFORE DELETE ON "SupplyRequestEvent"
BEGIN SELECT RAISE(ABORT, 'Request decisions are retained'); END;

ALTER TABLE "LabTestRequest" ADD COLUMN "templateSnapshot" TEXT;
ALTER TABLE "test_parameters" ADD COLUMN "retired" BOOLEAN NOT NULL DEFAULT false;

UPDATE "LabTestRequest"
SET "templateSnapshot" = (
  SELECT json_object(
    'id', t.id, 'name', t.name, 'code', t.code, 'category', t.category, 'sampleType', t.sampleType,
    'description', t.description, 'basePrice', t.basePrice, 'status', t.status,
    'allowDiscount', json(CASE WHEN t.allowDiscount THEN 'true' ELSE 'false' END),
    'parameters', json((SELECT json_group_array(json_object(
      'id', p.id, 'name', p.name, 'unit', p.unit, 'referenceRange', p.referenceRange,
      'refLow', p.refLow, 'refHigh', p.refHigh, 'resultType', p.resultType, 'options', p.options,
      'required', json(CASE WHEN p.required THEN 'true' ELSE 'false' END), 'displayOrder', p.displayOrder
    )) FROM (SELECT * FROM "test_parameters" WHERE "laboratoryTestId" = t.id ORDER BY "displayOrder", id) p)),
    'discountRules', json((SELECT json_group_array(json_object('id', d.id, 'percent', d.percent, 'instruction', d.instruction))
      FROM "test_discount_rules" d WHERE d."laboratoryTestId" = t.id))
  ) FROM "laboratory_tests" t WHERE t.id = "LabTestRequest"."laboratoryTestId"
)
WHERE "laboratoryTestId" IS NOT NULL;

CREATE TRIGGER "LabTestRequest_template_immutable" BEFORE UPDATE OF "templateSnapshot" ON "LabTestRequest"
WHEN NEW."templateSnapshot" IS NOT OLD."templateSnapshot"
BEGIN SELECT RAISE(ABORT, 'Lab order template snapshots are immutable'); END;

CREATE TABLE "RecordAccessEvent" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "actorId" TEXT NOT NULL,
  "actorRole" TEXT NOT NULL,
  "recordType" TEXT NOT NULL,
  "recordId" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "RecordAccessEvent_createdAt_id_idx" ON "RecordAccessEvent"("createdAt", "id");
CREATE TRIGGER "RecordAccessEvent_no_update" BEFORE UPDATE ON "RecordAccessEvent"
BEGIN SELECT RAISE(ABORT, 'Record access history is immutable'); END;
CREATE TRIGGER "RecordAccessEvent_no_delete" BEFORE DELETE ON "RecordAccessEvent"
BEGIN SELECT RAISE(ABORT, 'Record access history is retained'); END;

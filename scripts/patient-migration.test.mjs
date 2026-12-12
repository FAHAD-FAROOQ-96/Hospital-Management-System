import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

const migrations = new URL('../prisma/migrations/', import.meta.url);
const phaseOne = '20261210000200_link_repeat_appointments';
const reconciliation = '20261210000100_reconcile_existing_schema';
const scheduling = '20261210000300_patient_registry_and_scheduling';
const outpatient = '20261211000100_outpatient_orders_and_billing';
const inpatient = '20261211000200_emergency_and_inpatient';
const operations = '20261211000300_hospital_operations_and_portal';
const financialAdjustments = '20261211000400_inpatient_medication_and_refunds';
const diagnostics = '20261211000500_diagnostics_and_payer_billing';
const clinicalRecords = '20261211000600_outpatient_clinical_records';
const labAndBatches = '20261212000100_specimens_report_safety_and_batches';
const theatre = '20261212000200_operating_theatre';
const intensiveCare = '20261212000300_intensive_care';
const maternity = '20261212000400_maternity_care';
const bloodBank = '20261212000500_blood_bank';
const facilities = '20261212000600_facility_network';
const cashierCloseout = '20261212000700_cashier_closeout';
const versions = readdirSync(migrations, { withFileTypes: true })
  .filter(entry => entry.isDirectory())
  .map(entry => entry.name)
  .sort();

function applyThrough(db, last, first = versions[0]) {
  for (const version of versions.filter(version => version >= first && version <= last)) {
    db.exec(readFileSync(new URL(`${version}/migration.sql`, migrations), 'utf8'));
  }
}

function addVisit(db, phone, cnic) {
  return Number(db.prepare(`
    INSERT INTO Appointment (firstName, lastName, phone, appointmentType, age, gender, cnic, paymentMethod, updatedAt)
    VALUES ('Sample', 'Patient', ?, 'CHECKUP', 30, 'OTHER', ?, 'CASH', CURRENT_TIMESTAMP)
  `).run(phone, cnic).lastInsertRowid);
}

test('fresh migrations support repeated phones and unique patient identifiers', (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  applyThrough(db, phaseOne);

  const first = addVisit(db, '00000000101', null);
  const second = addVisit(db, '00000000101', null);
  assert.notEqual(first, second);
  db.prepare('INSERT INTO Patient (cnic) VALUES (?)').run('0000000000001');
  assert.throws(() => db.prepare('INSERT INTO Patient (cnic) VALUES (?)').run('0000000000001'), /UNIQUE constraint failed/);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('legacy appointments retain clinical links and ambiguous identities stay separate', (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  applyThrough(db, '20260729120000_add_better_auth_tables');

  const prescribed = addVisit(db, '00000000101', '00000-0000000-1');
  const ambiguousA = addVisit(db, '00000000102', '00000-0000000-2');
  const ambiguousB = addVisit(db, '00000000103', '0000000000002');
  db.exec(`
    INSERT INTO Doctor (id) VALUES (10);
    INSERT INTO Patient (id) VALUES (20);
  `);
  db.prepare(`
    INSERT INTO Prescription (id, appointmentId, doctorId, patientId, updatedAt)
    VALUES (30, ?, 10, 20, CURRENT_TIMESTAMP)
  `).run(prescribed);

  applyThrough(db, phaseOne, reconciliation);

  const visit = db.prepare('SELECT patientId, doctorId, cnic FROM Appointment WHERE id = ?').get(prescribed);
  assert.equal(visit.patientId, 20);
  assert.equal(visit.doctorId, 10);
  assert.equal(visit.cnic, '00000-0000000-1');
  assert.equal(db.prepare('SELECT patientId FROM Prescription WHERE id = 30').get().patientId, 20);
  assert.equal(db.prepare('SELECT cnic FROM Patient WHERE id = 20').get().cnic, '0000000000001');
  const patientFor = db.prepare('SELECT patientId FROM Appointment WHERE id = ?');
  assert.notEqual(patientFor.get(ambiguousA).patientId, patientFor.get(ambiguousB).patientId);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM Patient WHERE cnic IS NULL').get().count, 2);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('registry migration backfills demographics without rewriting visits or assuming a date of birth', (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  applyThrough(db, phaseOne);
  const first = addVisit(db, '00000000111', null);
  const second = addVisit(db, '00000000112', null);
  const patient = Number(db.prepare('INSERT INTO Patient DEFAULT VALUES').run().lastInsertRowid);
  db.prepare('UPDATE Appointment SET patientId = ? WHERE id IN (?, ?)').run(patient, first, second);
  const visits = db.prepare('SELECT * FROM Appointment ORDER BY id').all();

  applyThrough(db, scheduling, scheduling);

  assert.deepEqual(db.prepare('SELECT * FROM Appointment ORDER BY id').all(), visits);
  const registry = db.prepare('SELECT phone, dateOfBirth FROM Patient WHERE id = ?').get(patient);
  assert.equal(registry.phone, '00000000112');
  assert.equal(registry.dateOfBirth, null);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM DoctorAvailability').get().count, 0);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('outpatient migration retains medicine stock and seeds a ledger balance without inventing receipts', (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  applyThrough(db, scheduling);
  db.exec(`INSERT INTO Medicine (id, medicineName, strength, dosageForm, stock, updatedAt)
           VALUES (1, 'Sample stock', '1 mg', 'Tablet', 12, CURRENT_TIMESTAMP)`);
  applyThrough(db, outpatient, outpatient);
  assert.equal(db.prepare('SELECT stock FROM Medicine WHERE id = 1').get().stock, 12);
  const opening = db.prepare('SELECT kind, quantityDelta, balanceAfter FROM StockMovement WHERE medicineId = 1').get();
  assert.deepEqual({ ...opening }, { kind: 'OPENING', quantityDelta: 12, balanceAfter: 12 });
  assert.equal(db.prepare('SELECT count(*) AS count FROM InvoicePayment').get().count, 0);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('care migration enforces one open episode per patient and one occupant per bed', (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  applyThrough(db, inpatient);
  db.exec(`
    INSERT INTO Patient (id) VALUES (1), (2);
    INSERT INTO CareWard (id, name, kind) VALUES (1, 'Synthetic ward', 'INPATIENT');
    INSERT INTO CareBed (id, wardId, label) VALUES (1, 1, 'A'), (2, 1, 'B');
    INSERT INTO CareStay (id, patientId, source, arrivalReason) VALUES (1, 1, 'DIRECT', 'Sample'), (2, 2, 'EMERGENCY', 'Sample');
    INSERT INTO CareOccupancy (bedId, stayId) VALUES (1, 1);
  `);
  assert.throws(() => db.exec("INSERT INTO CareStay (patientId, source, arrivalReason) VALUES (1, 'EMERGENCY', 'Sample')"), /UNIQUE constraint failed/);
  assert.throws(() => db.exec('INSERT INTO CareOccupancy (bedId, stayId) VALUES (1, 2)'), /UNIQUE constraint failed/);
  assert.throws(() => db.exec('INSERT INTO CareOccupancy (bedId, stayId) VALUES (2, 1)'), /UNIQUE constraint failed/);
  db.exec("UPDATE CareStay SET status='DISCHARGED', endedAt=CURRENT_TIMESTAMP WHERE id=1");
  db.exec("INSERT INTO CareStay (patientId, source, arrivalReason) VALUES (1, 'DIRECT', 'New episode')");
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('operations migration preserves existing records and enforces one portal account per patient', (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  applyThrough(db, inpatient);
  db.exec(`
    INSERT INTO Patient (id, firstName) VALUES (1, 'Synthetic'), (2, 'Sample');
    INSERT INTO user (id, name, email, emailVerified, createdAt, updatedAt) VALUES ('patient', 'Synthetic', 'patient@example.test', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
  `);
  const before = db.prepare('SELECT * FROM Patient ORDER BY id').all();
  applyThrough(db, operations, operations);
  assert.deepEqual(db.prepare('SELECT * FROM Patient ORDER BY id').all(), before);
  assert.equal(db.prepare('SELECT count(*) AS count FROM PatientPortalLink').get().count, 0);
  db.exec("INSERT INTO PatientPortalLink (patientId, userId) VALUES (1, 'patient')");
  assert.throws(() => db.exec("INSERT INTO PatientPortalLink (patientId, userId) VALUES (2, 'patient')"), /UNIQUE constraint failed/);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('inpatient billing migration preserves outpatient invoices, lines, and posted payments', (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  applyThrough(db, operations);
  const visit = addVisit(db, '00000000601', null);
  db.prepare("INSERT INTO Invoice (id, appointmentId, patientName, actorId, totalMinor) VALUES (7, ?, 'Synthetic', 'cashier', 2000)").run(visit);
  db.exec(`
    INSERT INTO InvoiceLine (id, invoiceId, sourceKey, description, amountMinor) VALUES (8, 7, 'synthetic:8', 'Visit charge', 2000);
    INSERT INTO InvoicePayment (id, invoiceId, amountMinor, method, actorId, requestKey) VALUES (9, 7, 1200, 'CASH', 'cashier', 'payment-9');
  `);
  const before = ['Invoice', 'InvoiceLine', 'InvoicePayment'].map(table => db.prepare(`SELECT * FROM ${table}`).get());
  applyThrough(db, financialAdjustments, financialAdjustments);
  const { careStayId, ...invoice } = db.prepare('SELECT * FROM Invoice').get();
  assert.equal(careStayId, null);
  assert.deepEqual(invoice, { ...before[0] });
  assert.deepEqual(db.prepare('SELECT * FROM InvoiceLine').get(), before[1]);
  assert.deepEqual(db.prepare('SELECT * FROM InvoicePayment').get(), before[2]);
  assert.throws(() => db.exec("INSERT INTO Invoice (patientName, actorId, totalMinor) VALUES ('Synthetic', 'cashier', 0)"), /CHECK constraint failed/);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('diagnostics migration retains posted payments and their refund relationships', (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  applyThrough(db, financialAdjustments);
  const visit = addVisit(db, '00000000602', null);
  db.prepare("INSERT INTO Invoice (id, appointmentId, patientName, actorId, totalMinor) VALUES (7, ?, 'Synthetic', 'cashier', 2000)").run(visit);
  db.exec(`
    INSERT INTO InvoicePayment (id, invoiceId, amountMinor, method, actorId, requestKey) VALUES (9, 7, 1200, 'CASH', 'cashier', 'payment-9');
    INSERT INTO InvoiceRefund (id, paymentId, amountMinor, kind, reason, actorId, requestKey)
    VALUES (10, 9, 200, 'CORRECTION', 'Synthetic correction', 'cashier', 'refund-10');
  `);
  const payment = db.prepare('SELECT * FROM InvoicePayment').get();
  const refund = db.prepare('SELECT * FROM InvoiceRefund').get();
  applyThrough(db, diagnostics, diagnostics);
  const { payerClaimId, ...retainedPayment } = db.prepare('SELECT * FROM InvoicePayment').get();
  assert.equal(payerClaimId, null);
  assert.deepEqual(retainedPayment, { ...payment });
  assert.deepEqual(db.prepare('SELECT * FROM InvoiceRefund').get(), refund);
  assert.throws(() => db.exec('UPDATE InvoicePayment SET payerClaimId = 100 WHERE id = 9'), /FOREIGN KEY constraint failed/);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('clinical records preserve legacy visits and keep signed notes and amendments immutable', (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  applyThrough(db, diagnostics);
  const visit = addVisit(db, '00000000801', null);
  const other = addVisit(db, '00000000802', null);
  db.exec("INSERT INTO Patient (id, firstName) VALUES (1, 'Synthetic'), (2, 'Other')");
  db.prepare("UPDATE Appointment SET patientId = 1, notes = 'Legacy booking note' WHERE id = ?").run(visit);
  db.prepare("UPDATE Appointment SET patientId = 2 WHERE id = ?").run(other);
  const before = db.prepare('SELECT * FROM Appointment ORDER BY id').all();

  applyThrough(db, clinicalRecords, clinicalRecords);
  assert.deepEqual(db.prepare('SELECT * FROM Appointment ORDER BY id').all(), before);
  assert.equal(db.prepare('SELECT count(*) AS count FROM OutpatientNote').get().count, 0);

  db.exec(`
    INSERT INTO OutpatientNote (id, appointmentId, subjective, objective, assessment, plan, authorId, authorName, updatedAt)
    VALUES (1, ${visit}, 'Subjective', 'Objective', 'Assessment', 'Plan', 'doctor', 'Test doctor', CURRENT_TIMESTAMP);
  `);
  const addAmendment = () => db.exec(`
    INSERT INTO OutpatientNoteAmendment (id, noteId, reason, content, signerId, signerName, requestKey)
    VALUES (1, 1, 'Correction', 'Supplement', 'doctor', 'Test doctor', 'amendment');
  `);
  assert.throws(addAmendment, /require a signed encounter note/);
  db.exec("UPDATE OutpatientNote SET signedAt = CURRENT_TIMESTAMP, signedById = 'doctor', signedByName = 'Test doctor' WHERE id = 1");
  addAmendment();
  assert.throws(() => db.exec("UPDATE OutpatientNote SET plan = 'Rewritten' WHERE id = 1"), /notes are immutable/);
  assert.throws(() => db.exec('DELETE FROM OutpatientNote WHERE id = 1'), /notes are immutable/);
  assert.throws(() => db.exec("UPDATE OutpatientNoteAmendment SET content = 'Rewritten'"), /amendments are immutable/);
  assert.throws(() => db.exec('DELETE FROM OutpatientNoteAmendment'), /amendments are immutable/);
  assert.equal(db.prepare('SELECT plan FROM OutpatientNote WHERE id = 1').get().plan, 'Plan');

  db.exec(`
    INSERT INTO PatientAllergy (id, patientId, appointmentId, substance, substanceKey, category, severity, actorId, actorName)
    VALUES (1, 1, ${visit}, 'Synthetic', 'synthetic', 'OTHER', 'UNKNOWN', 'doctor', 'Test doctor');
    INSERT INTO OutpatientVital (id, appointmentId, actorId, actorName, actorRole, pulse, requestKey)
    VALUES (1, ${visit}, 'nurse', 'Test nurse', 'NURSE', 80, 'original');
  `);
  assert.throws(() => db.prepare("INSERT INTO PatientAllergyResolution (allergyId, appointmentId, reason, actorId, actorName) VALUES (1, ?, 'Correction', 'doctor', 'Test doctor')").run(other), /match the encounter patient/);
  assert.throws(() => db.prepare("INSERT INTO OutpatientVital (appointmentId, actorId, actorName, actorRole, pulse, requestKey, replacesId, correctionReason) VALUES (?, 'nurse', 'Test nurse', 'NURSE', 81, 'replacement', 1, 'Correction')").run(other), /same encounter/);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('lab and batch migration preserves physical stock and constrains lot allocations', (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  applyThrough(db, clinicalRecords);
  db.exec(`
    INSERT INTO Medicine (id, medicineName, strength, dosageForm, stock, updatedAt)
    VALUES (1, 'Legacy stock', 'Synthetic', 'Tablet', 17, CURRENT_TIMESTAMP),
           (2, 'Other medicine', 'Synthetic', 'Tablet', 0, CURRENT_TIMESTAMP);
    INSERT INTO StockMovement (id, medicineId, kind, quantityDelta, balanceAfter) VALUES (1, 1, 'OPENING', 17, 17);
  `);
  const before = db.prepare('SELECT * FROM StockMovement').all();
  applyThrough(db, labAndBatches, labAndBatches);
  assert.deepEqual(db.prepare('SELECT * FROM StockMovement').all(), before);
  assert.equal(db.prepare('SELECT stock FROM Medicine WHERE id = 1').get().stock, 17);
  assert.equal(db.prepare('SELECT count(*) AS count FROM MedicineBatch').get().count, 0);
  db.exec("INSERT INTO MedicineBatch (id, medicineId, lot, expiresOn, onHand) VALUES (1, 1, 'SYNTHETIC', '2099-01-01', 17), (2, 2, 'OTHER', '2099-01-01', 0)");
  assert.throws(() => db.exec("INSERT INTO StockBatchAllocation (movementId, batchId, quantityDelta, bucket) VALUES (1, 2, 1, 'ON_HAND')"), /medicine must match/);
  assert.throws(() => db.exec('UPDATE MedicineBatch SET onHand = -1 WHERE id = 1'), /CHECK constraint failed/);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('theatre migration preserves legacy visits and protects perioperative entries', (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  applyThrough(db, labAndBatches);
  const visit = addVisit(db, '00000001001', null);
  db.exec(`
    INSERT INTO Patient (id) VALUES (1), (2);
    INSERT INTO Doctor (id, name) VALUES (1, 'Synthetic surgeon');
    INSERT INTO user (id, name, email, emailVerified, createdAt, updatedAt) VALUES
      ('nurse', 'Synthetic nurse', 'phase10@example.test', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
    UPDATE Appointment SET patientId = 1, notes = 'Legacy booking note' WHERE id = ${visit};
  `);
  const before = db.prepare('SELECT * FROM Appointment WHERE id = ?').get(visit);
  applyThrough(db, theatre, theatre);
  assert.deepEqual(db.prepare('SELECT * FROM Appointment WHERE id = ?').get(visit), before);
  db.exec("INSERT INTO OperatingTheatre (id, name) VALUES (1, 'Synthetic theatre')");
  const booking = db.prepare(`
    INSERT INTO TheatreCase (theatreId, patientId, appointmentId, surgeonId, nurseId, procedure, priority, startsAt, endsAt)
    VALUES (1, ?, ?, 1, 'nurse', 'Synthetic case', 'ELECTIVE', 10, 20)
  `);
  assert.throws(() => booking.run(2, visit), /must match the encounter patient/);
  const booked = booking.run(1, visit).lastInsertRowid;
  db.prepare("INSERT INTO TheatreEvent (caseId, kind, actorId, actorName, details) VALUES (?, 'HANDOFF', 'nurse', 'Synthetic nurse', '{}')").run(booked);
  assert.throws(() => db.exec("UPDATE TheatreEvent SET details = '{\"changed\":true}'"), /append-only/);
  assert.throws(() => db.exec('DELETE FROM TheatreEvent'), /append-only/);
  assert.throws(() => db.exec('UPDATE TheatreCase SET patientId = 2'), /encounter is immutable/);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('ICU migration preserves ward occupancy and keeps a single open ICU admission per stay', (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  applyThrough(db, theatre);
  db.exec(`
    INSERT INTO Patient (id) VALUES (1);
    INSERT INTO CareWard (id, name, kind) VALUES (1, 'Synthetic ward', 'INPATIENT');
    INSERT INTO CareBed (id, wardId, label) VALUES (1, 1, 'A');
    INSERT INTO CareStay (id, patientId, source, arrivalReason) VALUES (1, 1, 'DIRECT', 'Sample');
    INSERT INTO CareOccupancy (bedId, stayId) VALUES (1, 1);
  `);
  const before = db.prepare('SELECT * FROM CareOccupancy').all();
  applyThrough(db, intensiveCare, intensiveCare);
  assert.deepEqual(db.prepare('SELECT * FROM CareOccupancy').all(), before);
  db.exec('INSERT INTO IcuEpisode (id, stayId) VALUES (1, 1)');
  assert.throws(() => db.exec('INSERT INTO IcuEpisode (stayId) VALUES (1)'), /UNIQUE constraint failed/);
  assert.throws(() => db.exec('UPDATE IcuEpisode SET endedAt = CURRENT_TIMESTAMP WHERE id = 1'), /CHECK constraint failed/);
  db.exec(`
    UPDATE IcuEpisode SET endedAt = CURRENT_TIMESTAMP, disposition = 'STEP_DOWN' WHERE id = 1;
    INSERT INTO IcuEpisode (id, stayId) VALUES (2, 1);
    INSERT INTO IcuObservation (id, episodeId, observedAt, actorId, actorName, measurements, escalation, requestKey)
    VALUES (1, 2, CURRENT_TIMESTAMP, 'nurse', 'Sample nurse', '{}', 'Sample escalation', 'fixture');
    INSERT INTO IcuAcknowledgement (observationId, actorId, actorName, note)
    VALUES (1, 'doctor', 'Sample doctor', 'Sample acknowledgement');
  `);
  assert.throws(() => db.exec("UPDATE IcuObservation SET notes = 'Changed'"), /append-only/);
  assert.throws(() => db.exec('DELETE FROM IcuAcknowledgement'), /append-only/);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM IcuEpisode WHERE endedAt IS NULL').get().n, 1);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('maternity migration preserves appointments and protects delivery relationships', (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  applyThrough(db, intensiveCare);
  const visit = addVisit(db, '00000001201', null);
  db.exec(`
    INSERT INTO Patient (id, firstName) VALUES (1, 'Synthetic mother'), (2, 'Synthetic newborn'), (3, 'Other');
    INSERT INTO Doctor (id, name) VALUES (1, 'Sample doctor');
    INSERT INTO user (id, name, email, emailVerified, createdAt, updatedAt)
    VALUES ('nurse', 'Sample nurse', 'phase12@example.test', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
    UPDATE Appointment SET patientId = 1 WHERE id = ${visit};
  `);
  const before = db.prepare('SELECT * FROM Appointment WHERE id = ?').get(visit);
  applyThrough(db, maternity, maternity);
  assert.deepEqual(db.prepare('SELECT * FROM Appointment WHERE id = ?').get(visit), before);
  const open = db.prepare("INSERT INTO MaternityCase (id, patientId, doctorId, nurseId, appointmentId) VALUES (?, ?, 1, 'nurse', ?)");
  assert.throws(() => open.run(1, 3, visit), /must match the case patient/);
  open.run(1, 1, visit);
  assert.throws(() => open.run(2, 1, visit), /UNIQUE constraint failed/);
  assert.throws(() => db.exec("INSERT INTO MaternityBirth (caseId, sequence, birthAt, outcome, sex) VALUES (1, 1, CURRENT_TIMESTAMP, 'LIVE_BIRTH', 'OTHER')"), /CHECK constraint failed/);
  db.exec(`
    INSERT INTO MaternityBirth (id, caseId, sequence, birthAt, outcome, sex, newbornId, firstName, lastName)
    VALUES (1, 1, 1, CURRENT_TIMESTAMP, 'LIVE_BIRTH', 'OTHER', 2, 'Sample', 'Newborn');
    INSERT INTO MaternityEntry (id, caseId, birthId, kind, actorId, actorName, details, requestKey)
    VALUES (1, 1, 1, 'NEWBORN_POSTNATAL', 'nurse', 'Sample nurse', '{}', 'synthetic');
  `);
  assert.throws(() => db.exec("UPDATE MaternityBirth SET outcome = 'STILLBIRTH'"), /append-only/);
  assert.throws(() => db.exec('DELETE FROM MaternityEntry'), /append-only/);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('blood bank migration preserves patient links and enforces exclusive unit reservations', (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  applyThrough(db, maternity);
  const visit = addVisit(db, '00000001301', null);
  db.exec(`
    INSERT INTO Patient (id) VALUES (1), (2);
    INSERT INTO Doctor (id, name) VALUES (1, 'Sample doctor');
    INSERT INTO user (id, name, email, emailVerified, createdAt, updatedAt)
    VALUES ('nurse', 'Sample nurse', 'phase13@example.test', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
    UPDATE Appointment SET patientId = 1 WHERE id = ${visit};
  `);
  const before = db.prepare('SELECT * FROM Appointment WHERE id = ?').get(visit);
  applyThrough(db, bloodBank, bloodBank);
  assert.deepEqual(db.prepare('SELECT * FROM Appointment WHERE id = ?').get(visit), before);
  db.exec(`
    INSERT INTO BloodDonor (id, reference, firstName, lastName) VALUES (1, 'DONOR', 'Synthetic', 'Donor');
    INSERT INTO BloodUnit (id, identifier, donationRef, donorId, component, "group", storage, collectedAt, expiresAt)
    VALUES (1, 'UNIT', 'DONATION', 1, 'RED_CELLS', 'O+', 'Synthetic stock', 10, 20);
  `);
  const reserve = db.prepare("INSERT INTO BloodRequest (id, patientId, appointmentId, doctorId, nurseId, unitId, component, indication, status) VALUES (?, ?, ?, 1, 'nurse', 1, 'RED_CELLS', 'Synthetic', 'RESERVED')");
  assert.throws(() => reserve.run(1, 2, visit), /must match the encounter patient/);
  reserve.run(1, 1, visit);
  assert.throws(() => reserve.run(2, 1, visit), /UNIQUE constraint failed/);
  db.exec(`
    INSERT INTO BloodCompatibility (requestId, unitId, specimenRef, reportRef, recipientGroup, outcome, validUntil, notes, actorId, actorName)
    VALUES (1, 1, 'Synthetic specimen', 'Synthetic report', 'O+', 'COMPATIBLE', 20, 'Synthetic', 'lab', 'Synthetic lab');
  `);
  assert.throws(() => db.exec("UPDATE BloodCompatibility SET notes = 'Changed'"), /append-only/);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('facility migration preserves care stays and protects database binding and open transfers', (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  applyThrough(db, bloodBank);
  db.exec(`
    INSERT INTO Patient (id, firstName, lastName) VALUES (1, 'Synthetic', 'Patient');
    INSERT INTO CareStay (id, patientId, source, arrivalReason) VALUES (1, 1, 'DIRECT', 'Synthetic');
  `);
  const before = db.prepare('SELECT * FROM CareStay').all();
  applyThrough(db, facilities, facilities);
  assert.deepEqual(db.prepare('SELECT * FROM CareStay').all(), before);
  db.exec("INSERT INTO FacilityIdentity (id, code) VALUES (1, 'MAIN')");
  assert.throws(() => db.exec("UPDATE FacilityIdentity SET code = 'NORTH'"), /binding is immutable/);
  assert.throws(() => db.exec("INSERT INTO FacilityIdentity (id, code) VALUES (2, 'NORTH')"), /CHECK constraint failed/);
  const offer = db.prepare("INSERT INTO FacilityOutbound (id, stayId, target, packet, offeredById, offeredByName) VALUES (?, 1, 'NORTH', 'Synthetic encrypted packet', 'doctor', 'Synthetic doctor')");
  offer.run('first');
  assert.throws(() => offer.run('other'), /UNIQUE constraint failed/);
  db.exec("UPDATE FacilityOutbound SET cancelledAt = CURRENT_TIMESTAMP WHERE id = 'first'");
  offer.run('other');
  assert.throws(() => db.exec("UPDATE FacilityOutbound SET completedAt = CURRENT_TIMESTAMP WHERE id = 'other'"), /CHECK constraint failed/);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('cashier closeout keeps old ledgers and freezes shift totals and attributed transactions', t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  applyThrough(db, facilities);
  const visit = addVisit(db, '00000000101', null);
  db.prepare("INSERT INTO Invoice (id, appointmentId, patientName, actorId, totalMinor) VALUES (7, ?, 'Sample', 'cashier', 3000)").run(visit);
  db.exec(`
    INSERT INTO InvoicePayment (id, invoiceId, amountMinor, method, actorId, requestKey)
      VALUES (1, 7, 1200, 'CASH', 'cashier', 'historical-payment');
    INSERT INTO InvoiceRefund (id, paymentId, amountMinor, kind, reason, actorId, requestKey)
      VALUES (1, 1, 200, 'CORRECTION', 'Sample', 'reviewer', 'historical-refund');
  `);
  const payment = db.prepare('SELECT * FROM InvoicePayment').get();
  const refund = db.prepare('SELECT * FROM InvoiceRefund').get();
  applyThrough(db, cashierCloseout, cashierCloseout);
  assert.deepEqual({ ...db.prepare('SELECT * FROM InvoicePayment').get() }, { ...payment, cashierShiftId: null });
  assert.deepEqual({ ...db.prepare('SELECT * FROM InvoiceRefund').get() }, { ...refund, cashierShiftId: null });

  db.exec(`
    INSERT INTO CashierShift (id, actorId, cashierName, businessDate, openingCashMinor, openKey)
      VALUES (1, 'cashier', 'Sample cashier', '2026-12-12', 100, 'shift-1');
  `);
  assert.throws(() => db.exec(`
    INSERT INTO CashierShift (actorId, cashierName, businessDate, openingCashMinor, openKey)
      VALUES ('cashier', 'Sample cashier', '2026-12-13', 100, 'shift-2');
  `), /UNIQUE constraint failed/);
  const post = db.prepare(`
    INSERT INTO InvoicePayment (invoiceId, amountMinor, method, actorId, requestKey, cashierShiftId)
      VALUES (7, 400, 'CASH', ?, ?, 1);
  `);
  assert.throws(() => post.run('other', 'wrong-cashier'), /posting cashier/);
  post.run('cashier', 'shift-payment');
  assert.throws(() => db.exec("UPDATE CashierShift SET closedAt = CURRENT_TIMESTAMP, closeKey = 'close-1' WHERE id = 1"), /three method totals/);
  db.exec(`
    INSERT INTO CashierShiftTotal (shiftId, method, paidMinor, refundedMinor, paymentCount, refundCount, observedMinor)
      VALUES (1, 'CASH', 400, 0, 1, 0, 475), (1, 'CARD', 0, 0, 0, 0, 0), (1, 'TRANSFER', 0, 0, 0, 0, 0);
    UPDATE CashierShift SET closedAt = CURRENT_TIMESTAMP, closeKey = 'close-1' WHERE id = 1;
  `);
  assert.throws(() => post.run('cashier', 'late-payment'), /posting cashier/);
  assert.throws(() => db.exec("UPDATE InvoicePayment SET amountMinor = 999 WHERE requestKey = 'shift-payment'"), /immutable/);
  assert.throws(() => db.exec("UPDATE CashierShiftTotal SET observedMinor = 500 WHERE shiftId = 1"), /immutable/);
  const review = db.prepare(`
    INSERT INTO CashierShiftReview (shiftId, reviewerId, reviewerName, decision, note, requestKey)
      VALUES (1, ?, 'Sample reviewer', 'EXPLAINED', 'Sample reason', 'review-1');
  `);
  assert.throws(() => review.run('cashier'), /different reviewer/);
  review.run('reviewer');
  assert.throws(() => db.exec("UPDATE CashierShiftReview SET note = 'changed' WHERE shiftId = 1"), /append-only/);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('duplicate review preserves existing history and only permits audited identity changes', t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  applyThrough(db, '20261212000700_cashier_closeout');
  const visit = addVisit(db, '00000001601', null);
  const maternityVisit = addVisit(db, '00000001602', null);
  db.exec(`
    INSERT INTO Patient (id, firstName) VALUES (100, 'Archived'), (101, 'Survivor'), (102, 'Mother');
    INSERT INTO Doctor (id, name) VALUES (100, 'Synthetic doctor');
    INSERT INTO user (id, name, email, emailVerified, createdAt, updatedAt)
      VALUES ('duplicate-nurse', 'Synthetic nurse', 'duplicate-nurse@example.test', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
    UPDATE Appointment SET patientId = 100 WHERE id = ${visit};
    UPDATE Appointment SET patientId = 102 WHERE id = ${maternityVisit};
    INSERT INTO Invoice (id, appointmentId, patientName, actorId, totalMinor) VALUES (100, ${visit}, 'Archived', 'billing', 1000);
    INSERT INTO InvoicePayment (id, invoiceId, amountMinor, method, actorId, requestKey)
      VALUES (100, 100, 1000, 'CASH', 'billing', 'duplicate-payment');
    INSERT INTO OperatingTheatre (id, name) VALUES (100, 'Synthetic theatre');
    INSERT INTO TheatreCase (id, theatreId, patientId, appointmentId, surgeonId, nurseId, procedure, priority, startsAt, endsAt)
      VALUES (100, 100, 100, ${visit}, 100, 'duplicate-nurse', 'Synthetic case', 'ELECTIVE', 10, 20);
    INSERT INTO MaternityCase (id, patientId, doctorId, nurseId, appointmentId)
      VALUES (100, 102, 100, 'duplicate-nurse', ${maternityVisit});
    INSERT INTO MaternityBirth (id, caseId, sequence, birthAt, outcome, sex, newbornId, firstName, lastName)
      VALUES (100, 100, 1, CURRENT_TIMESTAMP, 'LIVE_BIRTH', 'OTHER', 100, 'Synthetic', 'Newborn');
  `);
  const tables = ['Patient', 'Appointment', 'Invoice', 'InvoicePayment', 'TheatreCase', 'MaternityBirth'];
  const history = () => tables.map(table => db.prepare(`SELECT * FROM "${table}" ORDER BY id`).all());
  const before = history();
  const migration = '20261212000800_patient_duplicate_review';
  applyThrough(db, migration, migration);
  assert.deepEqual(history(), before);
  assert.throws(() => db.exec('UPDATE TheatreCase SET patientId = 101 WHERE id = 100'), /encounter is immutable/);
  assert.throws(() => db.exec('UPDATE MaternityBirth SET newbornId = 101 WHERE id = 100'), /append-only/);
  db.exec(`
    BEGIN;
    INSERT INTO PatientMerge (sourceId, targetId, actorId, actorName, reason, snapshot, requestKey)
      VALUES (100, 101, 'admin', 'Synthetic admin', 'Verified identity', '{}', 'merge-test');
  `);
  assert.throws(() => db.exec('UPDATE PatientMerge SET completedAt = CURRENT_TIMESTAMP WHERE sourceId = 100'), /after moving patient links/);
  db.exec(`UPDATE Appointment SET patientId = 101 WHERE id = ${visit};
    UPDATE TheatreCase SET patientId = 101 WHERE id = 100;`);
  assert.throws(() => db.exec("UPDATE MaternityBirth SET newbornId = 101, note = 'Altered' WHERE id = 100"), /append-only/);
  db.exec(`
    UPDATE MaternityBirth SET newbornId = 101 WHERE id = 100;
    UPDATE PatientMerge SET completedAt = CURRENT_TIMESTAMP WHERE sourceId = 100;
    COMMIT;
  `);
  assert.deepEqual(db.prepare('SELECT * FROM InvoicePayment').all(), before[3]);
  assert.deepEqual(db.prepare('SELECT * FROM Invoice').all(), before[2]);
  assert.deepEqual({ ...db.prepare('SELECT * FROM MaternityBirth').get() }, { ...before[5][0], newbornId: 101 });
  assert.deepEqual({ ...db.prepare('SELECT * FROM TheatreCase').get() }, { ...before[4][0], patientId: 101 });
  assert.throws(() => db.exec(`UPDATE Appointment SET patientId = 100 WHERE id = ${visit}`), /surviving patient/);
  assert.throws(() => db.exec("UPDATE Patient SET firstName = 'Changed' WHERE id = 100"), /profiles are retained/);
  assert.throws(() => db.exec('DELETE FROM PatientMerge WHERE sourceId = 100'), /history is retained/);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('appointment SMS migration keeps prior appointments opted out and protects delivery history', t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  applyThrough(db, '20261212000800_patient_duplicate_review');
  const visit = addVisit(db, '00000001701', null);
  const prior = db.prepare('SELECT * FROM Appointment WHERE id = ?').get(visit);
  const migration = '20261212000900_appointment_sms_reminders';
  applyThrough(db, migration, migration);
  assert.deepEqual(db.prepare('SELECT * FROM Appointment WHERE id = ?').get(visit), prior);
  assert.deepEqual(db.prepare('SELECT * FROM AppointmentSmsPreference').all(), []);
  const queue = db.prepare(`
    INSERT INTO AppointmentSms (id, appointmentId, revision, kind, phone, visitDate, visitTime, availableAt, expiresAt, updatedAt)
    VALUES (?, ?, 1, 'REMINDER', '+923000000001', '2099-01-01', '09:30', CURRENT_TIMESTAMP, '2099-01-01 04:30:00', CURRENT_TIMESTAMP)
  `);
  queue.run('scheduled', visit);
  assert.throws(() => queue.run('duplicate', visit), /UNIQUE constraint/);
  db.exec(`
    INSERT INTO AppointmentSmsEvent (messageId, status) VALUES ('scheduled', 'QUEUED');
    UPDATE AppointmentSms SET status = 'ACCEPTED', providerSid = 'synthetic-sid' WHERE id = 'scheduled';
    INSERT INTO AppointmentSmsEvent (messageId, status) VALUES ('scheduled', 'ACCEPTED');
  `);
  assert.throws(() => db.exec("UPDATE AppointmentSms SET visitTime = '10:00'"), /cannot be rewritten/);
  assert.throws(() => db.exec("UPDATE AppointmentSms SET providerSid = 'another-sid'"), /cannot be rewritten/);
  assert.throws(() => db.exec("UPDATE AppointmentSmsEvent SET status = 'DELIVERED'"), /append-only/);
  assert.throws(() => db.exec("DELETE FROM AppointmentSmsEvent"), /events are retained/);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});


test('demo completion migration preserves legacy lab orders and protects signed history', t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  applyThrough(db, '20261212000900_appointment_sms_reminders');
  const visit = addVisit(db, '00000009901', null);
  db.exec(`
    INSERT INTO Patient (id) VALUES (100);
    INSERT INTO Doctor (id) VALUES (100);
    INSERT INTO Prescription (id, appointmentId, doctorId, patientId, diagnosis, updatedAt)
      VALUES (100, ${visit}, 100, 100, 'Original diagnosis', CURRENT_TIMESTAMP);
    INSERT INTO laboratory_tests (id, name, code, updatedAt) VALUES ('demo','Original template','SYNTH',CURRENT_TIMESTAMP);
    INSERT INTO test_parameters (id, laboratoryTestId, name, updatedAt) VALUES ('demo-p','demo','Original parameter',CURRENT_TIMESTAMP);
    INSERT INTO LabTestRequest (id, prescriptionId, patientId, doctorId, testName, priority, laboratoryTestId, updatedAt)
      VALUES (100,100,100,100,'Original template','ROUTINE','demo',CURRENT_TIMESTAMP);
  `);
  const before = db.prepare('SELECT * FROM Prescription WHERE id = 100').get();
  const release = '20261212001000_signed_addenda_and_supply_requests';
  applyThrough(db, release, release);
  const snapshot = JSON.parse(db.prepare('SELECT templateSnapshot FROM LabTestRequest WHERE id = 100').get().templateSnapshot);
  assert.equal(snapshot.parameters[0].name, 'Original parameter');
  db.exec(`
    UPDATE test_parameters SET retired = true, name = 'New name' WHERE id = 'demo-p';
    INSERT INTO PrescriptionAddendum (prescriptionId, reason, content, signedBy, signerName, requestKey)
      VALUES (100, 'Demo', 'Clarification', 'doc', 'Demo doctor', 'demo-addendum');
  `);
  assert.deepEqual(db.prepare('SELECT * FROM Prescription WHERE id = 100').get(), before);
  assert.throws(() => db.exec('UPDATE LabTestRequest SET templateSnapshot = NULL'), /immutable/);
  assert.throws(() => db.exec('DELETE FROM PrescriptionAddendum'), /retained/);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

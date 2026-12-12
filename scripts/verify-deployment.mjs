import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { closeSync, openSync } from 'node:fs';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { createServer as createHttpServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { PrismaClient } from '@prisma/client';
import { demoEmail, demoId } from './demo-config.mjs';
import { copyDatabase } from './sqlite-copy.mjs';

const scratch = await mkdtemp(join(tmpdir(), 'hms-deployment-'));
const liveDb = join(scratch, 'hms-demo.db');
const backup = join(scratch, 'backup.db');
const restoreDirectory = join(scratch, 'restore');
const restored = join(restoreDirectory, 'hms-demo.db');
const log = join(scratch, 'app.log');
const dbUrl = 'file:' + liveDb.replaceAll('\\', '/');
const portFinder = createServer().listen(0, '127.0.0.1');
await once(portFinder, 'listening');
const port = portFinder.address().port;
await new Promise(resolve => portFinder.close(resolve));
const origin = 'http://127.0.0.1:' + port;
const mail = [];
const mailServer = createHttpServer(async (request, response) => {
  try {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    mail.push(JSON.parse(Buffer.concat(chunks).toString()));
    response.writeHead(201).end();
  } catch {
    response.writeHead(400).end();
  }
}).listen(0, '127.0.0.1');
await once(mailServer, 'listening');
const password = randomBytes(24).toString('base64url');
const env = { ...process.env, DATABASE_URL: dbUrl, HMS_DEMO_MODE: '1', HMS_DEMO_PASSWORD: password,
  HMS_EMAIL_TEST_URL: 'http://127.0.0.1:' + mailServer.address().port,
  HMS_FACILITY_CODE: 'MAIN', HMS_FACILITY_NAME: 'Synthetic Test Hospital', HMS_FACILITY_PEERS: '',
  BETTER_AUTH_URL: origin, BETTER_AUTH_SECRET: randomBytes(32).toString('hex'), PORT: String(port), HMS_LISTEN_HOST: '127.0.0.1',
};
let app;
let requestCount = 0;

async function startApp() {
  const fd = openSync(log, 'a', 0o600);
  try {
    app = spawn(process.execPath, ['scripts/start-demo.mjs'], { env, stdio: ['ignore', fd, fd] });
  } finally {
    closeSync(fd);
  }
  for (let attempt = 0; attempt < 120 && app.exitCode === null; attempt++) {
    const ready = await fetch(origin + '/api/health', { signal: AbortSignal.timeout(5000) })
      .then(async response => response.ok && (await response.json()).status === 'ready').catch(() => false);
    if (ready) return;
    await delay(500);
  }
  throw new Error('Demo did not reach readiness.');
}

async function stopApp() {
  if (!app || app.exitCode !== null || app.signalCode) return;
  const exited = once(app, 'exit');
  app.kill('SIGTERM');
  const timeout = setTimeout(() => app.kill('SIGKILL'), 7000);
  try { await exited; } finally { clearTimeout(timeout); }
}

async function request(path, expected, { cookie, body, method, forwardedHost } = {}) {
  const response = await fetch(origin + path, {
    method: method || (body ? 'POST' : 'GET'), redirect: 'manual', signal: AbortSignal.timeout(15000),
    headers: { Origin: origin, ...(forwardedHost ? { 'X-Forwarded-Host': forwardedHost } : {}), ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  }).catch(error => { throw new Error('Request failed for ' + path, { cause: error }); });
  const text = await response.text();
  assert.equal(response.status, expected, (method || (body ? 'POST' : 'GET')) + ' ' + path + ' ' + text.slice(0, 400));
  requestCount++;
  return {
    data: response.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text,
    location: response.headers.get('location'),
    cookie: response.headers.getSetCookie().map(value => value.split(';', 1)[0]).join('; '),
  };
}

async function signIn(role) {
  return (await request('/api/auth/sign-in/email', 200, { body: { email: demoEmail(role), password } })).cookie;
}

async function mailedLink(index) {
  for (let attempt = 0; attempt < 30 && !mail[index]; attempt++) await delay(100);
  assert(mail[index], 'Expected synthetic account email');
  return new URL(mail[index].text.split('\n').at(-1));
}

const day = value => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', dateStyle: 'short' }).format(value);
const cashier = '/api/billing/cashier';
const billing = '/api/billing';

async function exercise(db) {
  const reception = await signIn('reception');
  const doctor = await signIn('doctor');
  const nurse = await signIn('nurse');
  // Better Auth's sign-in limit applies per address, including different accounts.
  await delay(10_500);
  const lab = await signIn('lab');
  const pharmacy = await signIn('pharmacy');
  const admin = await signIn('admin');
  const anonymousRegistry = await request('/registry', 307);
  assert.equal(new URL(anonymousRegistry.location, origin).pathname, '/login');
  const forwardedHost = 'hms-proxy.invalid';
  const anonymousDashboard = await request('/super-admin/dashboard', 307, { forwardedHost });
  assert.equal(new URL(anonymousDashboard.location, origin).href, origin + '/login');
  await request('/super-admin/dashboard', 200, { cookie: admin, forwardedHost });
  const deniedDashboard = await request('/super-admin/dashboard', 307, { cookie: reception, forwardedHost });
  assert.equal(new URL(deniedDashboard.location, origin).href, origin + '/unauthorized');
  await delay(10_500);
  const covering = await signIn('covering-doctor');
  const patientAccount = await signIn('patient');
  const protectedRegistry = await request('/registry', 307, { cookie: patientAccount });
  assert.equal(new URL(protectedRegistry.location, origin).pathname, '/unauthorized');
  const portal = (await request('/api/portal', 200, { cookie: patientAccount })).data;
  assert.equal(portal.patient.lastName, 'Patient');
  assert(portal.patient.appointments.length > 1 && portal.patient.prescriptions.length);
  assert(portal.labs.length && portal.imaging.length && portal.discharges.length && portal.invoices.length);
  const portalPayment = portal.invoices.flatMap(invoice => invoice.payments)[0];
  await request('/billing/receipts/' + portalPayment.id, 200, { cookie: patientAccount });
  await request('/billing/refunds/' + portalPayment.refunds[0].id, 200, { cookie: patientAccount });

  const specimenSearch = await request('/laboratory/tests?q=DEMO-SPEC-001', 200, { cookie: lab });
  assert.match(specimenSearch.data, /Demo Lab Panel/);
  assert.doesNotMatch(specimenSearch.data, /Demo Pending Panel/);


  const registrationEmail = 'portal-' + randomUUID() + '@hms.example.test';
  await request('/api/auth/sign-up/email', 400, { body: { name: 'Demo Registration', email: 'portal@example.com', password } });
  const newPortal = await request('/api/auth/sign-up/email', 200, { body: { name: 'Demo Registration', email: registrationEmail, password } });
  assert(newPortal.cookie);
  assert.equal((await request('/api/portal', 200, { cookie: newPortal.cookie })).data.patient, null);
  await request('/super-admin/dashboard', 307, { cookie: newPortal.cookie });

  const fixture = { firstName: 'Synthetic', lastName: 'Deployment check', phone: '00000000001',
    gender: 'OTHER', cnic: '', location: '', dateOfBirth: '1995-01-02' };
  const patient = (await request('/api/patient/registry', 201, { cookie: reception, body: fixture })).data;
  const enrollment = (await request('/api/portal', 200, { cookie: admin, body: { action: 'issue', patientId: patient.id, email: registrationEmail } })).data;
  await request('/api/portal', 200, { cookie: newPortal.cookie, body: { action: 'claim', code: enrollment.code } });
  assert.equal((await request('/api/portal', 200, { cookie: newPortal.cookie })).data.patient.id, patient.id);
  const practitioner = await db.doctor.findUniqueOrThrow({ where: { userId: demoId('doctor') } });
  const today = day(new Date());
  const tomorrow = day(new Date(Date.now() + 86_400_000));
  async function slots(date) {
    const { data } = await request('/api/doctor/availability?doctorId=' + practitioner.id + '&date=' + date, 200, { cookie: reception });
    return data.slots;
  }
  const todaySlots = await slots(today);
  const bookingDate = todaySlots.length ? today : tomorrow;
  const available = todaySlots.length ? todaySlots : await slots(tomorrow);
  assert(available.length > 0);
  const booking = { ...fixture, age: 31, appointmentType: 'CHECKUP', paymentMethod: 'CASH', patientId: patient.id,
    doctorId: practitioner.id, appointmentDate: bookingDate, appointmentTime: available[0] };
  const visit = (await request('/api/appointments', 201, { cookie: reception, body: booking })).data;
  await request('/api/appointments', 409, { cookie: reception, body: booking });
  const followUpSlot = (await slots(tomorrow))[0];
  const followUp = (await request('/api/appointments', 201, { cookie: reception,
    body: { ...booking, appointmentDate: tomorrow, appointmentTime: followUpSlot } })).data;
  assert.equal(followUp.patientId, visit.patientId);
  const missed = '/api/appointments/' + followUp.id;
  await request(missed, 409, { cookie: reception, method: 'PATCH', body: { action: 'no-show', reason: 'Not yet due' } });
  await db.appointment.update({ where: { id: followUp.id }, data: { appointmentDate: new Date(day(new Date(Date.now() - 86_400_000)) + 'T00:00:00Z') } });
  const noShow = await request(missed, 200, { cookie: reception, method: 'PATCH', body: { action: 'no-show', reason: 'Synthetic missed visit' } });
  assert.equal(noShow.data.status, 'NO_SHOW');
  assert.equal((await request(billing + '?appointmentId=' + followUp.id, 200, { cookie: reception })).data.available.length, 0);
  const checkInDate = day(new Date());
  if (bookingDate !== checkInDate) {
    // The test still books through HTTP when CI runs after the final local slot.
    // Advance this one synthetic fixture to today's clinic before calling check-in.
    await db.appointment.update({ where: { id: visit.id }, data: { appointmentDate: new Date(checkInDate + 'T00:00:00Z') } });
  }
  const appointment = '/api/appointments/' + visit.id;
  await request(appointment, 200, { cookie: reception, method: 'PATCH', body: { action: 'check-in' } });
  const chart = appointment + '/clinical';
  await request(chart, 404, { cookie: covering });
  await request(chart, 201, { cookie: nurse, body: { action: 'vitals', readings: { pulse: 72 }, requestKey: randomUUID() } });
  const note = (await request(chart, 201, { cookie: doctor, body: { action: 'draft', version: 0,
    sections: { subjective: 'Synthetic presentation', objective: 'Synthetic exam', assessment: 'Demo assessment', plan: 'Demo plan' } } })).data;
  await request(chart, 201, { cookie: doctor, body: { action: 'sign', version: note.version } });

  const medicine = await db.medicine.findFirstOrThrow({ where: { medicineName: 'Demo Medicine' } });
  const test = await db.test.findFirstOrThrow({ where: { testName: 'Demo Lab Panel' } });
  const rx = (await request('/api/prescriptions/submit', 200, { cookie: doctor, body: {
    appointmentId: visit.id, diagnosis: 'Synthetic diagnosis',
    medicines: [{ medicineId: medicine.id, dosage: 'Demo only', frequency: 'Demo only', duration: 'Demo only', quantity: 3 }],
    tests: [{ testId: test.id }],
  } })).data.data;
  const addendum = '/api/prescriptions/' + rx.id + '/addenda';
  const clarification = { reason: 'Synthetic clarification', content: 'Original prescription remains on file.', requestKey: randomUUID() };
  await request(addendum, 404, { cookie: covering, body: clarification });
  await request(addendum, 201, { cookie: doctor, body: clarification });
  assert.equal((await request(addendum, 200, { cookie: admin })).data.addenda.length, 1);
  await request(appointment, 200, { cookie: doctor, method: 'PATCH', body: { action: 'complete' } });
  const order = await db.labTestRequest.findFirstOrThrow({ where: { prescriptionId: rx.id } });
  const labOrder = '/api/lab/orders/' + order.id;
  const collected = (await request(labOrder, 200, { cookie: lab, method: 'PATCH', body: { action: 'collect' } })).data;
  assert(collected.specimen.identifier);
  await db.laboratoryTest.update({ where: { id: order.laboratoryTestId }, data: { name: 'New template name' } });
  await request(labOrder, 200, { cookie: lab, method: 'PATCH', body: { action: 'start' } });
  const release = await request(labOrder, 200, { cookie: lab, method: 'PATCH', body: { action: 'release', values: [], resultNotes: 'Initial synthetic finding' } });
  assert.equal(JSON.parse(release.data.releasedReport).name, 'Demo Lab Panel');
  await request(labOrder + '/safety', 201, { cookie: lab, body: { action: 'correct', version: 1, reason: 'Synthetic correction',
    rows: [], textResult: '', notes: 'Corrected synthetic finding', requestKey: randomUUID() } });
  const pharmacyVisit = (await request('/api/pharmacy?appointmentId=' + visit.id, 200, { cookie: pharmacy })).data;
  const line = pharmacyVisit.prescription.medicines[0];
  const dispense = (await request('/api/pharmacy', 201, { cookie: pharmacy, body: { action: 'dispense',
    lineId: line.id, quantity: 2, requestKey: randomUUID() } })).data;
  assert.equal(dispense.quantityDelta, -2);

  const invoiceView = (await request(billing + '?appointmentId=' + visit.id, 200, { cookie: reception })).data;
  assert.equal(invoiceView.available.length, 3);
  const invoice = (await request(billing, 201, { cookie: reception, body: {
    action: 'invoice', appointmentId: visit.id, sources: invoiceView.available.map(item => item.sourceKey),
  } })).data;
  const shift = (await request(cashier, 200, { cookie: admin, body: { action: 'open', openingCashMinor: 1000, requestKey: randomUUID() } })).data;
  const payment = (await request(billing, 201, { cookie: admin, body: { action: 'payment',
    invoiceId: invoice.id, amountMinor: invoice.totalMinor, method: 'CASH', requestKey: randomUUID() } })).data;
  assert.equal(payment.cashierShiftId, shift.shiftId);
  const stock = (await request('/api/pharmacy?medicineId=' + medicine.id, 200, { cookie: pharmacy })).data;
  const lot = stock.find(item => item.id === dispense.id).batchAllocations[0];
  assert.equal(lot.batch.lot, 'DEMO-LOT');
  const returned = (await request('/api/pharmacy', 201, { cookie: pharmacy, body: { action: 'return', movementId: dispense.id, quantity: 1,
    batchId: lot.batchId, reason: 'Synthetic return', requestKey: randomUUID() } })).data;
  const amountMinor = returned.invoiceCredit.amountMinor;
  const refund = (await request(billing, 201, { cookie: admin, body: { action: 'refund', paymentId: payment.id,
    amountMinor, kind: 'CREDIT', reason: 'Synthetic credit refund', requestKey: randomUUID() } })).data;
  assert.equal(refund.cashierShiftId, shift.shiftId);

  const view = (await request(cashier, 200, { cookie: admin })).data.shifts.find(item => item.id === shift.shiftId);
  assert.equal(view.lines.find(row => row.method === 'CASH').expectedMinor, 1000 + invoice.totalMinor - amountMinor);
  await request(cashier, 200, { cookie: admin, body: { action: 'close', shiftId: shift.shiftId, snapshot: view.snapshot,
    observed: { CASH: 1000 + invoice.totalMinor - amountMinor, CARD: 0, TRANSFER: 0 }, requestKey: randomUUID() } });
  await request('/billing/receipts/' + payment.id, 200, { cookie: admin });
  await request('/billing/refunds/' + refund.id, 200, { cookie: admin });
  await request('/billing/receipts/' + payment.id, 404, { cookie: patientAccount });
  const supply = await db.testRequest.create({ data: { testName: test.testName, doctorId: practitioner.id, patientId: patient.id, appointmentId: visit.id } });
  const decision = { kind: 'test', id: supply.id, status: 'APPROVED', note: 'Synthetic availability review' };
  await request('/api/operations/requests', 403, { cookie: reception, body: decision });
  await request('/api/operations/requests', 200, { cookie: admin, body: decision });
  await request('/api/operations/requests', 200, { cookie: admin, body: { ...decision, status: 'COMPLETED' } });
  assert.equal(await db.supplyRequestEvent.count({ where: { testRequestId: supply.id } }), 2);

  const inviteEmail = 'synthetic-recovery@hms.example.test';
  await request('/api/admin/invite', 200, { cookie: admin, body: { name: 'Synthetic invitee', email: inviteEmail, role: 'NURSE' } });
  const invitation = await mailedLink(0);
  await request('/api/invite/accept', 200, { body: { token: invitation.pathname.split('/').at(-1), password } });
  await request('/api/auth/request-password-reset', 200, { body: { email: inviteEmail, redirectTo: origin + '/reset-password' } });
  const resetLink = await mailedLink(1);
  const reset = await fetch(resetLink, { redirect: 'manual' });
  const target = new URL(reset.headers.get('location'), origin);
  assert.equal(target.pathname, '/reset-password');
  assert(target.searchParams.get('token'));
  await request('/api/auth/reset-password', 200, { body: { token: target.searchParams.get('token'), newPassword: 'Synthetic-reset-' + password } });
  await request('/api/auth/sign-in/email', 200, { body: { email: inviteEmail, password: 'Synthetic-reset-' + password } });

  return { visitId: visit.id, paymentId: payment.id, refundId: refund.id, shiftId: shift.shiftId,
    labId: order.id, medicineId: medicine.id, invoice: (await request(billing + '?appointmentId=' + visit.id, 200, { cookie: admin })).data };
}

try {
  await startApp();
  const original = new PrismaClient({ datasourceUrl: dbUrl });
  let evidence;
  try { evidence = await exercise(original); } finally { await original.$disconnect(); }
  await copyDatabase(liveDb, backup);
  await assert.rejects(copyDatabase(liveDb, backup), { code: 'EEXIST' });
  await stopApp();
  await mkdir(restoreDirectory, { mode: 0o700 });
  await copyDatabase(backup, restored);
  env.DATABASE_URL = 'file:' + restored.replaceAll('\\', '/');
  await startApp();
  const admin = await signIn('admin');
  const doctor = await signIn('doctor');
  const restoredBilling = (await request(billing + '?appointmentId=' + evidence.visitId, 200, { cookie: admin })).data;
  assert.deepEqual(restoredBilling, evidence.invoice);
  const restoredChart = (await request('/api/appointments/' + evidence.visitId + '/clinical', 200, { cookie: doctor })).data;
  assert(restoredChart.note.signedAt && restoredChart.vitals.some(row => row.pulse === 72));
  await request('/operations/access-history', 200, { cookie: admin });
  await request('/operations/access-history', 307, { cookie: doctor });
  await request('/billing/receipts/' + evidence.paymentId, 200, { cookie: admin });
  await request('/billing/refunds/' + evidence.refundId, 200, { cookie: admin });
  const db = new PrismaClient({ datasourceUrl: env.DATABASE_URL });
  try {
    assert(await db.cashierShift.findFirst({ where: { id: evidence.shiftId, closedAt: { not: null } } }));
    assert(await db.labReportRevision.findFirst({ where: { requestId: evidence.labId, version: 2 } }));
    assert.equal((await db.medicine.findUniqueOrThrow({ where: { id: evidence.medicineId } })).stock, 99);
    assert(await db.recordAccessEvent.findFirst({ where: { actorId: demoId('doctor'), recordType: 'CLINICAL_CHART', recordId: String(evidence.visitId) } }));
    await db.user.update({ where: { id: demoId('doctor') }, data: { status: 'SUSPENDED' } });
    await request('/api/appointments/' + evidence.visitId + '/clinical', 401, { cookie: doctor });
  } finally {
    await db.$disconnect();
  }
  console.log('Verified ' + requestCount + ' HTTP checks, a consistent online backup, and a restored production restart.');
} catch (error) {
  console.error(error);
  console.error((await readFile(log, 'utf8').catch(() => '')).split('\n').slice(-22).join('\n'));
  process.exitCode = 1;
} finally {
  await stopApp();
  mailServer.close();
  console.log('Synthetic verification files: ' + scratch);
}

# Hospital Management System

A single-hospital management application for reception, clinicians, laboratory staff, pharmacy, billing, and hospital administrators. Patients can use a read-only portal to find their own appointments, released records, and bills.

**Stack:** Next.js App Router · React · TypeScript · Tailwind CSS · Prisma · SQLite · Better Auth

## What the system supports

| Workspace | Features |
| --- | --- |
| Reception | Patient registry, duplicate review, repeat visits, doctor availability, booking, rescheduling, cancellation, check-in, and opt-in SMS reminders with delivery tracking |
| Clinical care | Doctor schedules, patient history, outpatient vitals and corrections, longitudinal allergies, signed encounter notes and amendments, prescriptions, referrals, and lab orders |
| Laboratory | Unique specimen IDs, internal processing, external referrals, result release, versioned report corrections, and critical-result acknowledgement |
| Radiology | Outpatient and inpatient imaging orders, scheduling, accession tracking, study viewer links, radiologist sign-off, and released reports |
| Pharmacy | Batch and expiry tracking, earliest-expiry-first dispensing, stock movements, quarantine, disposal, and returns |
| Billing | Itemized outpatient and inpatient invoices, payer claims and remittances, partial payments, refunds, receipts, net collections, and daily cashier shift closeout and discrepancy review |
| Emergency and inpatient | Triage, admissions, ward and bed board, transfers, nursing observations and handovers, medication orders and administration charting, and printable discharge summaries |
| Operating theatre | Room and team scheduling, pre-operative checks, anaesthesia and operative records, recovery handoff, and signed addenda |
| Intensive care | ICU admissions and capacity, bed transfers and step-down with handoff, observations by admission, and clinician acknowledgement of escalations |
| Maternity | Antenatal assessments, labour admissions and progress, signed multiple-birth deliveries, newborn registration, and maternal and newborn postnatal follow-up |
| Blood bank | Donor registration, individually identified units, quarantine and expiry, laboratory compatibility records, issue, transfusion and reaction tracking |
| Hospital operations | Suppliers, purchase orders, partial deliveries, staff rosters, incident review, and management reports |
| Patient portal | One-time enrollment with staff identity verification, followed by access to the linked patient's own records |

## Run locally

Use Node.js **22.16 or later in the 22.x line** and pnpm **10**.

```sh
git clone https://github.com/FAHAD-FAROOQ-96/Hospital-Management-System.git
cd Hospital-Management-System
cp .env.example .env
pnpm install --frozen-lockfile --ignore-scripts
```

Set `BETTER_AUTH_SECRET` in `.env` to a generated secret. Set `BETTER_AUTH_URL` to the address you use to open the app.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
pnpm exec prisma migrate deploy
pnpm exec prisma generate
```

For the first administrator, set `HMS_ADMIN_EMAIL`, `HMS_ADMIN_PASSWORD`, and optionally `HMS_ADMIN_NAME` in `.env`. Run the bootstrap once, then remove the administrator password from the environment file.

```sh
node --env-file=.env --experimental-strip-types scripts/create-admin.ts
pnpm dev
```

Open [localhost:3000](http://localhost:3000) and sign in. Create staff accounts from the administrator dashboard. Configure doctor hours before booking, add wards and beds before admissions, and set medicine prices before dispensing. Scheduling, shifts, and collection dates use Pakistan time. Billing uses PKR.

## Verify and maintain

```sh
pnpm test
pnpm build
pnpm lint
```

The regression tests use in-memory SQLite databases and synthetic records. The repository includes the complete migration history for a fresh database. Keep environment files, populated databases, and backups local. See the [SQLite upgrade notes](docs/database-upgrades.md) before migrating an earlier installation.

GitHub CI also starts the production build, exercises a synthetic outpatient visit through cashier closeout, and verifies a database backup and restored restart. See the [deployment guide](docs/deployment.md) for the persistent Linux deployment and resettable Render demo.

See [demo release workflows](docs/demo-workflows.md) for appointment no-shows, signed prescription addenda, supply requests, account recovery tests, and record access history.

## Repository layout

| Path | Purpose |
| --- | --- |
| [src/app](src/app) | Pages, staff workspaces, the patient portal, and API routes |
| [src/lib](src/lib) | Authentication, record permissions, and hospital workflows |
| [src/modules](src/modules) | Patient, appointment, prescription, and inventory logic |
| [prisma](prisma) | Database schema and migrations |
| [scripts](scripts) | Administrator bootstrap and migration regression tests |

## Appointment reminders

Open **SMS reminders** from an appointment to record consent or review delivery history. Rescheduling refreshes the reminder and sends the new time. Cancellation withdraws pending reminders and queues a cancellation notice. See the [appointment SMS guide](docs/appointment-reminders.md) for provider and worker setup.

## Patient duplicate review

Administrators can compare possible duplicates from the registry, record that two patients are distinct, or merge a verified duplicate into a surviving record. Earlier patient numbers remain searchable, and clinical and payment records retain their identifiers. See the [duplicate review guide](docs/patient-duplicates.md).

## Inpatient medication and billing

Open **Medication chart** from an inpatient episode. The assigned doctor orders each scheduled dose and specifies both the clinical dose and the inventory units. Nurses chart doses as given or omitted. The stock ledger records inventory use when a dose is given. Resolve open medication orders before discharging the patient.

Open **Inpatient billing** from the same episode. Staff can invoice charted medication and approved ward or service charges. An administrator records the ward or service charge explicitly. Pharmacy can return verified stock after invoicing, which credits the original invoice at its original unit price. An administrator can record a refund against the original payment and print a refund receipt. The refund entry records a completed cash or external transaction. Staff process external tender reversals through their payment provider.

Open **Cashier reconciliation** in Billing to start a shift, compare drawer and electronic counts against posted payments and refunds, and close the shift. See the [cashier reconciliation guide](docs/cashier-reconciliation.md) for shift ownership, discrepancy review, and daily reports.

## Imaging, external diagnostics, and payer billing

- Doctors order imaging from an assigned appointment or active care episode. Radiology technicians record scheduling, performance, and accession numbers. Radiologists save findings and impressions, then sign and release the report. Administrators set study prices. Released reports appear in the linked patient portal, and approved staff can open an optional HTTPS link to a separately hosted study viewer.
- In **External lab orders**, administrators configure partners and lab staff refer an existing request. Staff record dispatch and transcribe the received report. Release makes the result available through the original lab request, billing workflow, and patient portal.
- In **Insurance and corporate billing**, administrators configure payers and dated patient coverage. Staff create a claim from an invoice with eligible coverage and record submission. Administrators record payer decisions and post full or partial remittances. The invoice shows patient and payer amounts due separately, and each posted remittance generates a receipt.

Staff handle study storage, specimen shipment, partner communications, payer submission, and external fund transfers in their respective systems, then record the outcomes in HMS. Each invoice supports one payer claim.

## Outpatient clinical records

- Reception checks in the patient through the existing appointment workflow. Nurses open the **Outpatient vitals queue** to record measurements. Corrections keep the original measurements, the replacement, the reason, and the staff member who recorded each entry.
- The assigned doctor opens **Clinical record** from the appointment to review vitals and update patient allergies. Allergy entries carry forward to repeat visits. Marking an allergy inactive requires a reason and keeps the original entry.
- The doctor saves and signs the four-section encounter note. The signature identifies the signed draft version, signing clinician, and time. Once signed, the note is locked. A correction or addendum is appended as a separately signed amendment. Doctors can sign or amend notes after marking the visit complete.

## Lab safeguards and batch stock

- Collect or dispatch a specimen using its existing unique label or let HMS generate a specimen ID. Lab staff can publish a correction from a released report. The current version appears in the clinician and patient views. The staff report keeps earlier versions and correction reasons. Lab staff flag critical results in HMS after following their communication procedure. The ordering doctor acknowledges them from the **Outstanding critical results** queue.
- Open **Batches and expiry** in Pharmacy to receive stock, verify existing stock against its packaging, inspect lot balances, and record disposal. Purchase receipts can include a lot and expiry for each received line. Legacy quantities and receipts without verified lot details remain in unverified stock. Both outpatient dispensing and inpatient administration use verified, unexpired lots in earliest-expiry order.
- Select the original lot when returning a tracked dispense. Returns go into quarantine and any invoice credit uses the original price. Quarantined and expired units stay part of physical stock until disposal.

## Operating theatre

- Administrators configure rooms and book cases in Pakistan time against an existing outpatient appointment or active inpatient admission. The theatre schedule prevents overlapping bookings for a room, patient, or assigned staff member. Administrators can reschedule a case before preparation and cancel it before the procedure starts.
- The assigned nurse records identity, procedure and site verification, and the consent record reference. The assigned anaesthetist, when included on the case, signs the assessment and the anaesthesia record. The lead surgeon records the start and signs the operative record. Nursing can record intraoperative observations and completes the case by recording the recovery handoff.
- Clinical entries retain the authenticated author and timestamp. Later changes use signed addenda. An open theatre case must be resolved before cancelling its linked appointment or closing its inpatient admission.

## Intensive care

- Administrators add an ICU ward and beds in the **Ward and bed board**. The **ICU board** shows occupied, available, and out-of-service beds. The attending doctor admits the patient to ICU from an eligible emergency or inpatient care episode or a direct admission request.
- From the care episode, nurses and the attending doctor can move a patient between ICU beds. The attending doctor can step the patient down to a ward. ICU admission and transfers record the reason and receiving team handoff. Step-down preserves the inpatient stay, and ICU readmission starts a new monitoring chart within that stay.
- The assigned doctor and nurses record measurements, support and devices, and clinical notes in the ICU chart. Escalations are entered by staff and acknowledged by the attending doctor in HMS. The chart records manual observations and has no bedside-monitor integration. Historical observations remain available after step-down, referral, or discharge.

## Maternity

- The assigned doctor opens **Maternity care** from a checked-in or completed appointment or an active admission and assigns a nurse. The team records antenatal assessments. The doctor links the mother's active admission before starting labour.
- The team adds labour observations, and the doctor signs the delivery record. A multiple-birth delivery is saved as one transaction. Each live-born newborn receives a separate patient registry number. Stillbirth outcomes are documented in the delivery record.
- The team records maternal and newborn assessments separately. These follow-ups remain available after the maternal hospital discharge. The doctor closes the maternity case with a documented disposition. Access to this chart is limited to the assigned maternity doctor and nurse.

## Blood bank

- Blood bank staff register donors and receive units into quarantine with the donation reference, component, recorded group, storage location, and expiry. Lab staff record the screening decision and report reference before making an accepted, unexpired unit available.
- The assigned doctor requests one unit per transfusion request and chooses a nurse. Lab staff enter externally determined compatibility results with specimen and report references. A current compatible result reserves a specific unexpired unit before issue. HMS tracks these results without interpreting blood groups or performing tests.
- The assigned nurse verifies the recipient and unit identifiers and records start, completion, or stoppage. The clinical team can document reactions, and the timeline records author and time. An issued unit that was never started can be returned to quarantine for review. Open requests must be resolved before the encounter closes.

## Multiple facilities

Each facility runs its own HMS instance with a separate SQLite database, origin, auth secret, and staff accounts. Staff can belong to more than one facility by receiving an account at each one. Open **Facilities** to move between configured partners. See the [facility setup guide](docs/facilities.md) for deployment, transfers, and reporting.

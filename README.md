# Hospital Management System

A single-hospital management application for reception, clinicians, laboratory staff, pharmacy, billing, and hospital administrators. Patients can use a read-only portal to find their own appointments, released records, and bills.

**Stack:** Next.js App Router · React · TypeScript · Tailwind CSS · Prisma · SQLite · Better Auth

## What the system supports

| Workspace | Features |
| --- | --- |
| Reception | Patient registry and search, repeat visits, doctor availability, booking conflict checks, rescheduling, cancellation, and check-in |
| Clinical care | Doctor schedules, patient history, prescriptions, referrals, and lab orders |
| Laboratory | Sample collection, processing, drafts, result release, and historical reports |
| Pharmacy | Partial dispensing, stock movements, medicine prices, and returns before invoicing |
| Billing | Itemized outpatient invoices, partial payments, printable receipts, and daily posted collections |
| Emergency and inpatient | Triage, admissions, ward and bed board, transfers, nursing observations, handovers, and printable discharge summaries |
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

Set `BETTER_AUTH_SECRET` in `.env` to a generated secret. Keep the two auth URLs aligned with the address you use to open the app.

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

## Repository layout

| Path | Purpose |
| --- | --- |
| [src/app](src/app) | Pages, staff workspaces, the patient portal, and API routes |
| [src/lib](src/lib) | Authentication, record permissions, and hospital workflows |
| [src/modules](src/modules) | Patient, appointment, prescription, and inventory logic |
| [prisma](prisma) | Database schema and migrations |
| [scripts](scripts) | Administrator bootstrap and migration regression tests |

## Current scope

The current implementation covers the workflows above. Inpatient medication administration, inpatient charging, refunds, and returns after invoicing remain future work.

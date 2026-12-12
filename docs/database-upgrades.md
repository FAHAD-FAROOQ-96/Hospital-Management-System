# Upgrading an existing SQLite database

Stop the app and make a SQLite backup before upgrading. Test the migration and restore on a copy first. Relative SQLite paths are resolved from `prisma/schema.prisma`.

```sh
pnpm exec prisma migrate status
```

Databases that used only the original Prisma migrations can apply the new migrations with `migrate deploy`.

Some earlier development copies already contain the lab, staff, invitation, and fee tables from schema pushes. If the database already matches the **entire** `20261210000100_reconcile_existing_schema` schema and its migration history is missing that entry, compare it with a scratch database migrated through that migration before recording the reconciliation as applied. Use this command only after confirming the schemas match.

```sh
pnpm exec prisma migrate resolve --applied 20261210000100_reconcile_existing_schema
```

Then deploy the pending migrations, verify status, and regenerate Prisma Client.

```sh
pnpm exec prisma migrate deploy
pnpm exec prisma migrate status
pnpm exec prisma generate
pnpm test
```

The patient-link migration keeps existing links, restores missing links from prescriptions or consistent legacy orders, and creates patient records for the remaining visits. Existing phone numbers remain available for search.

The registry migration backfills demographics from the latest booking. The outpatient migration opens the medicine stock ledger at each recorded balance. New financial records, bed inventory, staff shifts, and patient portal links begin empty so staff can configure them from verified records.

The inpatient billing migration retains existing invoice numbers, invoice lines, and payments. It adds inpatient invoice links, medication charting, invoice credits, and refund records.

The diagnostics and payer billing migration adds imaging, external lab, and payer tables. It adds a nullable claim reference to the existing payment table in place so earlier payments and their refund links are retained. Configure staff roles, partner records, and payer coverage after deployment.

The outpatient clinical records migration adds tables linked to existing patients and appointments. Historical bookings and notes remain in place. The new chart starts empty until authorized staff record vitals, allergies, and encounter notes. SQLite triggers protect signed notes and amendments.

The lab safeguards and batch-stock migration adds tables for specimen IDs, report corrections, critical alerts, and lot allocations. Existing lab reports, stock counts, and movement history remain in place. Before dispensing historical unverified stock, record its verified lot and expiry in Pharmacy. Verification reclassifies existing units without increasing stock.

The operating theatre migration adds rooms, case bookings, and append-only perioperative entries. Existing patients, appointments, and stays retain their IDs and history. Configure rooms and assign active staff before booking cases.

The intensive care migration adds ICU admissions, observations, and acknowledgements. Existing wards, beds, and occupancy remain in place. Administrators can configure ICU wards and beds after the upgrade.

The maternity migration adds case, birth, and clinical timeline records. It keeps existing registry and encounter records in place. Live-born newborn registry records are created when an assigned doctor signs a new delivery.

The blood bank migration adds donor, unit, request, compatibility, and event tables without rewriting existing data. Enter donor and unit identifiers from verified records when beginning to use the blood bank.

The multi-facility migration adds database binding, transfer, patient identity mapping, and aggregate snapshot tables. It leaves existing staff and patient records at their original facility. Use the [facility setup guide](facilities.md) to bind each database to its own deployment.

The cashier closeout migration adds shifts, saved tender totals, and discrepancy reviews. It adds nullable shift links to invoice payments and refunds. Existing entries retain their amounts, methods, actors, timestamps, and receipt links.

The duplicate review migration adds review and merge audit tables and guards on patient links. It leaves all existing patient, clinical, and billing rows in place. An administrator must review and confirm each merge in the registry.

The appointment SMS migration adds consent, message, and delivery event tables. It leaves existing appointments and their history in place. Existing visits are opted out until staff confirm consent.

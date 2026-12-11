# Multiple facilities

Run one HMS deployment per facility. Configure an independent SQLite database, HTTPS origin and Better Auth secret for each deployment. Provision staff through the local administrator. Existing single-facility deployments can continue to use the default `MAIN` identity.

## Setup

1. Pick a short, unique code for each facility. In the environment for the primary database use `HMS_FACILITY_CODE=MAIN` and its display name. At a new facility use its own code and a new SQLite file. Set the local `BETTER_AUTH_URL` and generate a distinct `BETTER_AUTH_SECRET` for each site.
2. Back up an existing database before upgrading. Apply the migrations, generate the Prisma client, then bind each database from the deployment's environment.

   ```sh
   pnpm exec prisma migrate deploy
   pnpm exec prisma generate
   node --env-file=.env scripts/configure-facility.mjs
   ```

3. Generate a 32-byte exchange key for each participating pair. Place the same key in both partners' server-only configurations. Use a different key for each pair. Keep keys in private environment storage.

   ```sh
   node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
   ```

   Example for the main site, with the other facility's code, name, origin, and the pair's key.

   ```dotenv
   HMS_FACILITY_CODE=MAIN
   HMS_FACILITY_NAME="Main Hospital"
   HMS_FACILITY_PEERS='[{"code":"NORTH","name":"North Hospital","url":"https://north.example.test","secret":"REPLACE_WITH_GENERATED_43_CHARACTER_KEY"}]'
   ```

   Configure the north site with its own code and an entry for `MAIN`. Restart both instances after changing their configuration. Deploy HTTPS origins for real transfers. Loopback HTTP is accepted for local testing.

## Patient transfers

- The referring doctor opens **Facility transfers** for an active stay, chooses a destination and records the transfer reason and handoff. Share the encrypted packet with that destination through the hospital's established communications channel. A packet expires after 48 hours and the referring doctor can reissue it for the same transfer.
- A receiving doctor reviews the packet in that facility's HMS instance, verifies identity and checks the local registry. Enter a verified local patient number to link an existing record the first time. Otherwise HMS creates a local patient record. Subsequent transfers reuse the established facility identity. Accepting creates a local care episode awaiting admission and generates a receipt. Declining generates a decline receipt.
- Send the receipt back to the referring doctor. Confirm an accepted receipt after the patient has left the originating facility. This closes the originating stay as referred and releases its bed using the normal discharge rules. A decline receipt leaves the originating stay open and lets the team arrange another transfer. Existing clinical records remain at the facility that created them.

The exchange includes identity basics and the clinical summary the referring doctor enters. Staff exchange packets and receipts manually. Configure partner access before using the workspace.

## Reporting

Local management reports use the facility's own database. In **Facility reporting**, administrators can compare their live aggregate totals with imported partner snapshots for the same Pakistan-time period. Generate a report packet for the receiving facility and paste it into that facility's reporting workspace. Packet snapshots contain aggregate counts and net posted collections. The table displays the snapshot time and leaves a facility out of the comparison until a matching report is imported.

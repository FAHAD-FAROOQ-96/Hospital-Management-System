# Demo deployment and release verification

The hosted demo uses synthetic records and dedicated demo accounts. Keep its database and authentication secret separate from a hospital installation. Demo mode accepts patient signup with a fictional address ending in `@hms.example.test` and disables outbound SMS. New accounts can use a one-time enrollment code to access a specific synthetic patient record. Share the seeded account password privately.

## Verify a release locally

Use Node.js 22 and the pnpm version specified in the package manifest. From a clean checkout, run the build with a scratch database and a local application origin.

```sh
export DATABASE_URL="file:$(pwd)/prisma/hms-build.db"
export BETTER_AUTH_URL=http://127.0.0.1:3000
export BETTER_AUTH_SECRET="$(node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("hex"))')"
pnpm install --frozen-lockfile --ignore-scripts
pnpm exec prisma generate
pnpm test
pnpm build
node scripts/verify-deployment.mjs
```

The verification command makes its own temporary database and starts the production app on a loopback port. It exercises patient signup and portal enrollment, registration, a repeat visit, booking conflict checks, check-in, record permissions, nursing, signed notes, prescriptions, specimen collection, a corrected lab report, partial dispensing, a stock return, invoicing, payment, a refund, receipts, and cashier closeout. It then makes a live SQLite backup, restores a separate file, restarts the app against the restored data, and reads the clinical and billing records again. GitHub runs the same checks on pushes to `main` and pull requests. Verification files use synthetic data and their temporary path is printed when the command finishes.

## Deploy to a persistent Linux VM

Use the facility-owned Linux VM and keep the app under `/opt/hms`. Install Node.js 22 and pnpm 10, create an unprivileged `hms` system user, and run the dependency install, Prisma generation, and build commands above from `/opt/hms`. Configure HTTPS for the chosen hostname with a reverse proxy to `127.0.0.1:3000`.

Save these variables in the root-owned `/etc/hms-demo.env` with mode `0600`. Generate distinct random values for the auth secret and demo password.

```dotenv
HMS_DEMO_MODE=1
DATABASE_URL=file:/var/lib/hms-demo/hms-demo.db
BETTER_AUTH_URL=https://demo.example.org
BETTER_AUTH_SECRET=REPLACE_WITH_RANDOM_SECRET
HMS_DEMO_PASSWORD=REPLACE_WITH_RANDOM_DEMO_PASSWORD
```

Install the included systemd unit and start it. The unit creates the persistent state directory. Startup applies migrations, seeds once, binds the facility, and starts the app. The readiness endpoint returns HTTP 200 after the database is accessible.

```sh
sudo install -m 0644 deploy/hms-demo.service /etc/systemd/system/hms-demo.service
sudo systemctl daemon-reload
sudo systemctl enable --now hms-demo
curl --fail https://demo.example.org/api/health
```

The existing SMS worker can run separately when the app is configured outside demo mode with an authorized messaging provider. For a persistent demo, take backups before changing versions. Retain an off-machine copy and record the app commit that matches it.

## Deploy a resettable Render demo

Connect the GitHub repository in a Render account and create a Blueprint using the included `render.yaml`. It selects a free web service and generates both secrets. Retrieve the demo password from the service's environment and distribute it privately. After the service is ready, open the generated URL and check `/api/health`. Free Render files reset on redeploy or spin-down, so the demo returns to its starter data. Use the persistent VM for a shared demo that needs to retain edits. [Render Blueprints](https://render.com/docs/infrastructure-as-code) · [Free web service storage](https://render.com/docs/free)

Demo sign-in addresses are `admin@hms.example.test`, `reception@hms.example.test`, `doctor@hms.example.test`, `covering-doctor@hms.example.test`, `nurse@hms.example.test`, `lab@hms.example.test`, `pharmacy@hms.example.test`, and `patient@hms.example.test`. They share the deployment's demo password. Start with **Demo** in patient and catalog searches, **Zara** in the registry, then **Check duplicates**, **DEMO-SPEC-001** or **Demo Lab Panel** in laboratory records, and **DEMO-UNIT-001** in blood inventory. The seeded patient account has example results, receipts and a discharge summary. A newly registered account still requires its own enrollment code. All examples are synthetic.

## Back up and restore SQLite

`sqlite-copy.mjs` uses SQLite’s online backup API. It checks database integrity and foreign keys before publishing the destination. Provide an existing directory and a new filename for each copy.

```sh
node scripts/sqlite-copy.mjs /var/lib/hms-demo/hms-demo.db /secure/backups/hms-before-release.db
node scripts/sqlite-copy.mjs /secure/backups/hms-before-release.db /secure/restore/hms-demo.db
```

In a recovery, stop the app and any worker before switching the database path to the verified restored file. Keep the recovered file with restricted permissions and validate signin, record counts, and key receipts before reopening access. Restore to a separate directory so the current database and its SQLite sidecar files remain available for recovery. When rolling back across a schema change, pair the restored backup with its known matching application commit.

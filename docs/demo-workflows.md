# Demo release workflows

Use synthetic data at the hosted demo. The deployment contains a sample laboratory partner and sample insurer and employer records. Lab dispatch, imaging study references, and payer decisions can be exercised through the existing staff workflows using fictional references. Live email, SMS, lab, imaging, and payer connections require separate provider configuration.

- **Appointments** lets reception record a no-show after the appointment slot ends. The visit status and reason are recorded, pending reminders are withdrawn, and billing omits a new appointment charge. Previously issued invoices retain their balances and audit history.
- **Operations → Supply requests** lets administrators approve or reject a request and record fulfillment once the item is available. A decision records the reviewer and reason. Stock receipts, dispensing, and lab result release keep their existing separate workflows.
- **Prescription addenda** let the prescribing doctor sign clarifications. The signature and text are append-only. The original medication quantities, lab orders, dispensing, and financial records stay as recorded.
- **Laboratory results** use the template snapshot attached to the order. New prescriptions use the current template through the test catalog ID. Retired fields remain available to historical orders.
- **Operations → Record access history** shows recent successful reads of clinical charts, patient histories, lab reports, portal records, and payment and refund receipts. Suspended staff lose access through the server-side session guard.
- **Account invitations** generate a copyable synthetic link in the hosted demo. Tests use a loopback email simulator to exercise email invitations and self-service password reset. For live email, set `HMS_EMAIL_FROM` to an authorized sender and `HMS_RESEND_API_KEY` in private environment settings. [Resend integration reference](https://resend.com/better-auth)

GitHub CI exercises the main role handoffs, cross-record denials, and recovery from a restored SQLite backup. For a hospital rollout, choose approved hosting and live providers and have hospital staff validate the workflows against their policies and expected load.

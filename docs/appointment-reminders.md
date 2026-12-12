# Appointment SMS reminders

Staff can confirm the patient's consent when booking, or open **SMS reminders** from an existing appointment to verify a mobile number or stop texting. Consent applies to that appointment. A local Pakistani mobile number is accepted in 03xxxxxxxxx format, and international numbers use +country format.

The first reminder is due 24 hours before the visit, or promptly for appointments booked within 24 hours. A reschedule queues the new time immediately and schedules a later reminder when the new time is more than 24 hours away. Cancellation queues a notice and withdraws pending reminders. Check-in and opt-out also withdraw unsent reminders. A text already submitted to the carrier may still arrive. SMS includes the facility name and appointment time. It excludes patient names, diagnoses, and cancellation reasons.

The appointment's **Delivery history** shows queued messages, provider acceptance, delivery, failures, and superseded messages. A provider acceptance is the acknowledgement of submission. A delivery status comes from the provider's callback. Dispatch retries an explicit rate-limit response up to three attempts. An interrupted or ambiguous submission is marked unconfirmed so an automatic retry cannot send a second copy.

## Enable live delivery

1. Obtain a Twilio sender number enabled for your recipients and configure the provider's opt-out handling. Use the facility's production HTTPS URL for delivery callbacks. [Twilio Message API](https://www.twilio.com/docs/messaging/api/message-resource)
2. Set `HMS_TWILIO_ACCOUNT_SID`, `HMS_TWILIO_AUTH_TOKEN`, `HMS_TWILIO_FROM`, and `HMS_TWILIO_CALLBACK_URL` on the app. The callback must end in `/api/appointment-reminders/twilio`. HMS attaches the message query parameter and verifies the signed POST status updates. [Twilio status callbacks](https://www.twilio.com/docs/messaging/guides/track-outbound-message-status) · [Twilio request validation](https://www.twilio.com/docs/usage/security)
3. Generate a random `HMS_REMINDER_WORKER_TOKEN` of at least 32 characters and set the same value on the app and its worker. Start one worker per facility. Set `HMS_REMINDER_APP_URL` if the worker reaches the app through a different origin than `BETTER_AUTH_URL`.

   ```sh
   node --env-file=.env scripts/appointment-reminder-worker.mjs
   ```

   The worker runs every 30 seconds. Use `--once` for a scheduler or manual run. Bookings and appointment updates save the queue inside the database transaction. Existing visits stay opted out until staff confirm consent.

'use client';

import Link from 'next/link';
import { WorkflowForm, WorkflowStatus, field } from '@/app/(dashboard)/operations/WorkflowForm';
import { button, dateTime, input, label, panel, useWorkspace } from '@/app/(dashboard)/operations/ui';

type Event = { id: number; status: string; code: string | null; createdAt: string };
type Message = { id: string; lastFour: string; kind: string; status: string; code: string | null;
  visitDate: string; visitTime: string; availableAt: string; attempts: number; events: Event[] };
type Desk = { firstName: string; lastName: string; phone: string; status: string; configured: boolean;
  appointmentDate: string | null; appointmentTime: string | null; smsPreference: { phone: string; enabled: boolean } | null; messages: Message[] };

const kinds: Record<string, string> = { REMINDER: 'Appointment reminder', RESCHEDULED: 'Reschedule notice', CANCELLED: 'Cancellation notice' };
const statuses: Record<string, string> = {
  QUEUED: 'Queued', SENDING: 'Sending', ACCEPTED: 'Accepted by provider', SENT: 'Sent by provider', DELIVERED: 'Delivered',
  FAILED: 'Failed', SUPERSEDED: 'Replaced or withdrawn', EXPIRED: 'Expired', UNKNOWN: 'Delivery unconfirmed',
};
const notes: Record<string, string> = {
  OPTED_OUT: 'Patient opted out', PREFERENCE_CHANGED: 'Recipient changed', APPOINTMENT_CHANGED: 'Appointment changed',
  SEND_WINDOW_CLOSED: 'Send window closed', ATTEMPT_INTERRUPTED: 'Attempt interrupted',
  RATE_LIMITED: 'Provider rate limit', PROVIDER_REJECTED: 'Provider rejected the request', PROVIDER_UNCONFIRMED: 'Provider response was inconclusive',
};
const codeText = (code: string) => notes[code] ?? 'Provider code ' + code;

export default function ReminderDesk({ id }: { id: number }) {
  const { data, error, message, busy, run, reload } = useWorkspace<Desk>('/api/appointments/' + id + '/reminders');
  const preference = data?.smsPreference;
  return <main className="mx-auto max-w-4xl space-y-4 bg-slate-50 p-6 text-slate-900">
    <header className="space-y-1">
      <Link href="/appointments" className="text-blue-700 underline">Appointments</Link>
      <h1 className="text-2xl font-bold">Appointment reminders</h1>
      {data && <p>{data.firstName} {data.lastName} · Appointment #{id} · {label(data.status)}
        {data.appointmentDate && ' · ' + data.appointmentDate.slice(0, 10) + ' at ' + data.appointmentTime + ' Pakistan time'}
      </p>}
    </header>
    <WorkflowStatus error={error} message={message} loading={!data} />
    {data && <>
      <section className={panel}>
        <h2 className="font-semibold">SMS preference</h2>
        {!data.configured && <p className="text-sm text-amber-900">SMS delivery is awaiting provider configuration.</p>}
        <p>SMS {preference?.enabled ? 'enabled' : 'disabled'} for this appointment.</p>
        {data.status === 'SCHEDULED' && <WorkflowForm key={preference?.phone ?? data.phone} busy={busy}
          title={preference?.enabled ? 'Save SMS number' : 'Enable SMS reminders'}
          onSubmit={form => void run({ enabled: true, phone: field(form, 'phone'), consentConfirmed: form.has('consent') }, 'SMS preferences saved.')}>
          <label className="block text-sm">Mobile number<input className={input} type="tel" name="phone" required maxLength={40}
            defaultValue={preference?.phone ?? data.phone} /></label>
          <label className="block text-sm"><input type="checkbox" name="consent" required /> The patient agreed to appointment reminders and schedule updates at this number.</label>
        </WorkflowForm>}
        {preference?.enabled && <button className="rounded border px-3 py-2 text-sm" type="button" disabled={busy}
          onClick={() => void run({ enabled: false }, 'SMS reminders disabled.')}>Stop SMS for this appointment</button>}
      </section>
      <section className={panel}>
        <div className="flex items-center justify-between gap-3"><h2 className="font-semibold">Delivery history</h2>
          <button type="button" className={button} onClick={reload}>Refresh delivery status</button></div>
        {!data.messages.length && <p>No messages recorded.</p>}
        {data.messages.map(row => <article className="space-y-1 border-t pt-2" key={row.id}>
          <h3 className="font-medium">{kinds[row.kind]} · {statuses[row.status]}</h3>
          <p className="text-sm">Appointment {row.visitDate} at {row.visitTime} · Recipient ending in {row.lastFour} · {row.attempts} send {row.attempts === 1 ? 'attempt' : 'attempts'}</p>
          {row.status === 'QUEUED' && <p className="text-sm">Scheduled for {dateTime(row.availableAt)}</p>}
          <details><summary className="cursor-pointer text-sm text-blue-700">Status timeline</summary>
            <ol className="list-disc pl-5 text-sm">{row.events.map(event => <li key={event.id}>
              {dateTime(event.createdAt)} · {statuses[event.status]}{event.code && ' · ' + codeText(event.code)}
            </li>)}</ol>
          </details>
        </article>)}
      </section>
    </>}
  </main>;
}

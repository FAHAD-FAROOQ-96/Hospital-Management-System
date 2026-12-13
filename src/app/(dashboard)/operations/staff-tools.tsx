'use client';

import Link from 'next/link';

import { useState, type FormEvent } from 'react';
import { hospitalDate } from '@/modules/appointment/calendar';
import { formatPkr } from '@/lib/money';
import { button, dateTime, input, label, operationsJson, panel, pkInput, useWorkspace } from './ui';

function Feedback({ error, message }: { error?: string; message?: string }) {
  return <>{error && <p role="alert" className="rounded bg-red-50 p-3 text-red-800">{error}</p>}{message && <p role="status">{message}</p>}</>;
}

function DateFilter({ from, to, onFilter }: { from: string; to: string; onFilter: (from: string, to: string) => void }) {
  return <form className="flex flex-wrap items-end gap-3" onSubmit={event => {
    event.preventDefault(); const values = new FormData(event.currentTarget); onFilter(String(values.get('from')), String(values.get('to')));
  }}><label>From<input name="from" type="date" required className={input} defaultValue={from} /></label><label>Through<input name="to" type="date" required className={input} defaultValue={to} /></label><button className={button}>Apply dates</button></form>;
}

type Shift = { id: number; userId: string; department: string; startsAt: string; endsAt: string; cancelledAt: string | null; user: { name: string; role: string } };
type RosterData = { staff: { id: string; name: string; role: string }[]; shifts: Shift[] };

export function Roster({ manage }: { manage: boolean }) {
  const today = hospitalDate();
  const future = new Date(Date.parse(`${today}T00:00:00Z`) + 6 * 86400000).toISOString().slice(0, 10);
  const [range, setRange] = useState({ from: today, to: future });
  const [edit, setEdit] = useState<Shift | null>(null);
  const { data, error, message, busy, run } = useWorkspace<RosterData>('/api/operations/roster', `?${new URLSearchParams(range)}`);
  return <><Feedback error={error} message={message} /><DateFilter {...range} onFilter={(from, to) => setRange({ from, to })} />
    {manage && <form key={edit?.id ?? 'new'} className={panel} onSubmit={event => {
      event.preventDefault(); const form = event.currentTarget; const v = new FormData(form);
      const toTimestamp = (name: string) => `${v.get(name)}:00+05:00`;
      void run({ action: 'shift', id: edit?.id, userId: v.get('userId'), department: v.get('department'), startsAt: toTimestamp('start'), endsAt: toTimestamp('end') }, 'Shift saved.').then(ok => { if (ok) { setEdit(null); form.reset(); } });
    }}><h2 className="font-semibold">{edit ? 'Edit shift' : 'Add shift'} · Pakistan time</h2><div className="grid gap-3 sm:grid-cols-2">
      <label>Staff member<select name="userId" className={input} required defaultValue={edit?.userId ?? ''}><option value="">Choose staff</option>{data?.staff.map(staff => <option value={staff.id} key={staff.id}>{staff.name} · {staff.role}</option>)}</select></label>
      <label>Department<input name="department" className={input} maxLength={100} required defaultValue={edit?.department ?? ''} /></label>
      <label>Starts<input name="start" type="datetime-local" className={input} required defaultValue={pkInput(edit?.startsAt)} /></label><label>Ends<input name="end" type="datetime-local" className={input} required defaultValue={pkInput(edit?.endsAt)} /></label></div>
      <div className="flex gap-3"><button className={button} disabled={busy}>Save shift</button>{edit && <button type="button" onClick={() => setEdit(null)}>New shift</button>}</div>
    </form>}
    <section className={panel}><h2 className="font-semibold">{manage ? 'Department shifts' : 'My shifts'}</h2>{data?.shifts.map(shift => <div key={shift.id} className="flex flex-wrap justify-between gap-2 border-t pt-2"><div><strong>{shift.user.name} · {shift.department}</strong><p>{dateTime(shift.startsAt)} through {dateTime(shift.endsAt)}{shift.cancelledAt ? ' · Cancelled' : ''}</p></div>
      {manage && !shift.cancelledAt && <div className="space-x-3"><button type="button" onClick={() => setEdit(shift)} className="text-blue-700">Edit</button><button type="button" disabled={busy} onClick={() => { if (window.confirm('Cancel this roster shift?')) void run({ action: 'cancel', id: shift.id }, 'Shift cancelled.'); }} className="text-blue-700">Cancel shift</button></div>}</div>)}{data?.shifts.length === 0 && <p>No shifts in this range.</p>}</section>
  </>;
}

type Incident = { id: number; title: string; category: string; severity: string; location: string; details: string; status: string; reporterName: string; createdAt: string;
  reviews: { id: number; status: string; note: string; actorName: string; createdAt: string }[] };
const categories = ['PATIENT_SAFETY', 'MEDICATION', 'EQUIPMENT', 'SECURITY', 'OTHER'];
const severities = ['LOW', 'MODERATE', 'HIGH', 'CRITICAL'];

export function Incidents({ manage }: { manage: boolean }) {
  const { data, error, message, busy, run } = useWorkspace<Incident[]>('/api/operations/incidents');
  return <><Feedback error={error} message={message} />
    <form className={panel} onSubmit={event => { event.preventDefault(); const form = event.currentTarget;
      void run({ action: 'report', ...Object.fromEntries(new FormData(form)) }, 'Incident submitted.').then(ok => { if (ok) form.reset(); });
    }}><h2 className="font-semibold">Report an incident</h2><div className="grid gap-3 sm:grid-cols-2">
      <label>Title<input className={input} name="title" required maxLength={150} /></label><label>Location<input className={input} name="location" required maxLength={120} /></label>
      <label>Category<select className={input} name="category">{categories.map(value => <option key={value} value={value}>{label(value)}</option>)}</select></label>
      <label>Severity<select className={input} name="severity">{severities.map(value => <option key={value} value={value}>{label(value)}</option>)}</select></label></div>
      <label>Description<textarea className={input} name="details" required maxLength={10000} /></label><button className={button} disabled={busy}>Submit incident</button>
    </form>
    <h2 className="font-semibold">{manage ? 'Incident review queue' : 'My submitted incidents'}</h2>
    {data?.map(item => <details key={item.id} className={panel}><summary className="cursor-pointer font-medium">#{item.id} · {item.title} · {label(item.severity)} · {label(item.status)}</summary>
      <p>{label(item.category)} · {item.location} · {item.reporterName} · {dateTime(item.createdAt)}</p><p className="whitespace-pre-wrap">{item.details}</p>
      {item.reviews.map(review => <div className="border-t pt-2" key={review.id}><strong>{label(review.status)} · {review.actorName} · {dateTime(review.createdAt)}</strong><p className="whitespace-pre-wrap">{review.note}</p></div>)}
      {manage && <form className="border-t pt-2" onSubmit={event => { event.preventDefault(); const form = event.currentTarget;
        void run({ action: 'review', id: item.id, ...Object.fromEntries(new FormData(form)) }, 'Review recorded.').then(ok => { if (ok) form.reset(); });
      }}><div className="grid gap-3 sm:grid-cols-2"><label>Status<select name="status" className={input} defaultValue={item.status}><option value="OPEN">Open</option><option value="IN_REVIEW">In review</option><option value="RESOLVED">Resolved</option></select></label>
        <label>Review note<textarea name="note" className={input} required maxLength={5000} /></label></div><button className={`${button} mt-2`} disabled={busy}>Record review</button></form>}
    </details>)}{data?.length === 0 && <p>No incidents in this view.</p>}
  </>;
}

type ManagerReport = { appointments: { status: string; _count: number }[]; incidentCounts: { status: string; _count: number }[]; lab: number;
  invoices: { _count: number; _sum: { totalMinor: number | null } }; payments: { method: string; _count: number; _sum: { amountMinor: number | null } }[];
  dispensed: { kind: string; _sum: { quantityDelta: number | null } }[]; beds: number; occupied: number; emergency: number; admissions: number; discharges: number; procurementMinor: number;
  creditMinor: number; refundedByMethod: { method: string; amountMinor: number }[] };

export function Reports() {
  const today = hospitalDate(); const [range, setRange] = useState({ from: today, to: today });
  const { data, error } = useWorkspace<ManagerReport>('/api/operations/reports', `?${new URLSearchParams(range)}`);
  const collected = data?.payments.reduce((sum, line) => sum + (line._sum.amountMinor ?? 0), 0) ?? 0;
  const refunded = data?.refundedByMethod.reduce((sum, line) => sum + line.amountMinor, 0) ?? 0;
  const cards = data ? [
    ['Appointments', data.appointments.reduce((sum, row) => sum + row._count, 0)], ['Released laboratory reports', data.lab],
    ['Medicine units dispensed', Math.abs(data.dispensed.find(row => row.kind === 'DISPENSE')?._sum.quantityDelta ?? 0)],
    ['Medicine units returned', data.dispensed.find(row => row.kind === 'RETURN')?._sum.quantityDelta ?? 0], ['Emergency arrivals', data.emergency],
    ['Inpatient inventory units administered', Math.abs(data.dispensed.find(row => row.kind === 'INPATIENT_ADMINISTRATION')?._sum.quantityDelta ?? 0)],
    ['Admissions', data.admissions], ['Discharges and referrals', data.discharges], ['Beds occupied now', `${data.occupied} / ${data.beds}`],
    ['Issued invoices', `${data.invoices._count} · ${formatPkr(data.invoices._sum.totalMinor ?? 0)}`], ['Net posted collections', formatPkr(collected - refunded)],
    ['Posted refunds', formatPkr(refunded)], ['Issued invoice credits', formatPkr(data.creditMinor)], ['Received procurement value', formatPkr(data.procurementMinor)],
  ] : [];
  return <><div className="flex flex-wrap gap-4 text-blue-700"><Link href="/operations/requests">Supply requests</Link><Link href="/operations/access-history">Record access history</Link><Link href="/operations/lab-catalog">Lab catalog linking</Link></div>
    <Feedback error={error} /><DateFilter {...range} onFilter={(from, to) => setRange({ from, to })} />
    {data && <><div className="grid gap-3 sm:grid-cols-3">{cards.map(([title, value]) => <div key={title} className={panel}><h2>{title}</h2><p className="text-xl font-semibold">{value}</p></div>)}</div>
      <div className="grid gap-3 sm:grid-cols-3">
        <section className={panel}><h2 className="font-semibold">Appointments by status</h2>{data.appointments.map(row => <p key={row.status}>{label(row.status)} · {row._count}</p>)}</section>
        <section className={panel}><h2 className="font-semibold">Collections by method</h2>{data.payments.map(row => <p key={row.method}>{label(row.method)} · {formatPkr(row._sum.amountMinor ?? 0)} · {row._count} payments</p>)}</section>
        <section className={panel}><h2 className="font-semibold">Refunds by method</h2>{data.refundedByMethod.map(row => <p key={row.method}>{label(row.method)} · {formatPkr(row.amountMinor)}</p>)}</section>
        <section className={panel}><h2 className="font-semibold">Reported incidents by current status</h2>{data.incidentCounts.map(row => <p key={row.status}>{label(row.status)} · {row._count}</p>)}</section>
      </div>
    </>}
  </>;
}

export function Enrollment({ initialPatientId }: { initialPatientId?: string }) {
  const [code, setCode] = useState(''); const [error, setError] = useState(''); const [message, setMessage] = useState(''); const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const values = new FormData(event.currentTarget);
    const native = event.nativeEvent as SubmitEvent;
    const disabling = (native.submitter as HTMLButtonElement | null)?.value === 'disable';
    if (disabling && !window.confirm('Disable portal access and invalidate any outstanding code for this patient?')) return;
    setBusy(true); setCode(''); setError(''); setMessage('');
    try {
      const result = await operationsJson<{ code?: string }>('/api/portal', { action: disabling ? 'disable' : 'issue', patientId: Number(values.get('patientId')), email: values.get('email') });
      setCode(result.code ?? ''); if (disabling) setMessage('Portal access disabled.');
    } catch (error) { setError(error instanceof Error ? error.message : 'Unable to update portal access.'); }
    finally { setBusy(false); }
  }
  return <><Feedback error={error} message={message} /><form onSubmit={submit} className={panel}>
    <p>Confirm the patient’s identity and account email before issuing a code. The patient must already have an account.</p><label>Patient number<input name="patientId" type="number" min="1" required className={input} defaultValue={initialPatientId} /></label><label>Portal account email<input name="email" type="email" className={input} /></label>
    <div className="flex gap-3"><button className={button} disabled={busy} value="issue">Issue one-time code</button><button type="submit" value="disable" disabled={busy}>Disable access</button></div></form>
    {code && <div className={panel}><p>Share this code directly with the verified patient. It expires in 30 minutes.</p><output className="select-all break-all font-mono font-semibold">{code}</output></div>}
  </>;
}

'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { button, dateTime, input, label, panel, useWorkspace } from '@/app/(dashboard)/operations/ui';

type Chart = { stay: { status: string; patient: { firstName: string | null; lastName: string | null };
  doses: { id: number; medicineName: string; dose: string; route: string; notes: string | null; dueAt: string; stockUnits: number; status: string;
    orderedAt: string; orderedByName: string; chartedAt: string | null; administeredAt: string | null; chartedByName: string | null; chartNote: string | null;
    medicine: { stock: number }; movement: { batchAllocations: { batchId: number; quantityDelta: number; batch: { lot: string; expiresOn: string } }[] } | null }[] }; medicines: { id: number; medicineName: string; dosageForm: string; strength: string }[] };

function localTimestamp(value: string) {
  return `${value}${value.length === 16 ? ':00' : ''}+05:00`;
}

export default function MedicationChart({ id, role }: { id: number; role: string }) {
  const { data, error, message, busy, run } = useWorkspace<Chart>(`/api/care/${id}/medications`);
  const [editing, setEditing] = useState<{ id: number; action: 'administer' | 'omit' | 'cancel' } | null>(null);
  const active = data?.stay.status === 'ADMITTED';

  function order(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    void run({ action: 'order', ...Object.fromEntries(values), medicineId: Number(values.get('medicineId')), stockUnits: Number(values.get('stockUnits')), dueAt: localTimestamp(String(values.get('dueAt'))) }, 'Dose ordered.').then(ok => { if (ok) form.reset(); });
  }

  function chart(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const values = new FormData(event.currentTarget);
    const time = String(values.get('givenAt') ?? '');
    void run({ action: editing.action, doseId: editing.id, note: values.get('note'),
      ...(editing.action === 'administer' ? { givenAt: time ? localTimestamp(time) : new Date().toISOString() } : {}) }, 'Medication record saved.').then(ok => { if (ok) setEditing(null); });
  }

  return <main className="mx-auto max-w-5xl space-y-4 p-6 text-gray-900">
    <Link className="text-blue-700 underline" href={`/care/${id}`}>Care episode #{id}</Link>
    <h1 className="text-2xl font-bold">Inpatient medication chart</h1>
    {data && <p>{data.stay.patient.firstName} {data.stay.patient.lastName} · {label(data.stay.status)}</p>}
    {error && <p role="alert" className="rounded bg-red-50 p-3 text-red-900">{error}</p>}{message && <p role="status">{message}</p>}
    {active && role === 'DOCTOR' && <form onSubmit={order} className={panel}><h2 className="font-semibold">Order a scheduled dose</h2><div className="grid gap-3 sm:grid-cols-2">
      <label>Medicine<select className={input} name="medicineId" required defaultValue=""><option value="">Choose medicine</option>{data?.medicines.map(medicine => <option key={medicine.id} value={medicine.id}>{medicine.medicineName} · {medicine.strength} · {medicine.dosageForm}</option>)}</select></label>
      <label>Scheduled time (Pakistan time)<input className={input} type="datetime-local" name="dueAt" required /></label>
      <label>Ordered dose (include unit)<input className={input} name="dose" required maxLength={120} /></label><label>Route<input className={input} name="route" required maxLength={80} /></label>
      <label>Inventory units to use<input className={input} name="stockUnits" type="number" min="1" max="10000" required /></label>
    </div><label>Administration instructions<textarea className={input} name="notes" maxLength={2000} /></label><button className={button} disabled={busy}>Order dose</button></form>}
    <section className={panel}><h2 className="font-semibold">Scheduled doses</h2>{data?.stay.doses.map(dose => <article key={dose.id} className="space-y-2 border-t pt-3">
      <h3 className="font-medium">{dose.medicineName} · {label(dose.status)}</h3><p>{dose.dose} · {dose.route} · Due {dateTime(dose.dueAt)}</p>
      <p>{dose.stockUnits} inventory units · Ordered by {dose.orderedByName} · {dateTime(dose.orderedAt)}</p>{dose.notes && <p>{dose.notes}</p>}
      {dose.administeredAt && <p>Administered {dateTime(dose.administeredAt)}</p>}{dose.chartedAt && <p>Recorded by {dose.chartedByName} · {dateTime(dose.chartedAt)}{dose.chartNote && ` · ${dose.chartNote}`}</p>}
      {dose.movement?.batchAllocations.map(row => <p key={row.batchId}>Lot {row.batch.lot} · {-row.quantityDelta} units · Expiry {row.batch.expiresOn}</p>)}
      {active && dose.status === 'ORDERED' && <div className="flex gap-3 text-blue-700">
        {role === 'NURSE' && <><button type="button" onClick={() => setEditing({ id: dose.id, action: 'administer' })}>Record administration</button><button type="button" onClick={() => setEditing({ id: dose.id, action: 'omit' })}>Record omitted dose</button></>}
        {role === 'DOCTOR' && <button type="button" onClick={() => setEditing({ id: dose.id, action: 'cancel' })}>Cancel order</button>}
      </div>}
      {editing?.id === dose.id && dose.status === 'ORDERED' && <form key={`${dose.id}:${editing.action}`} onSubmit={chart} className="space-y-2 rounded bg-blue-50 p-3">
        {editing.action === 'administer' && <label>Actual time (Pakistan time, defaults to now)<input className={input} name="givenAt" type="datetime-local" step="1" /></label>}
        <label>{editing.action === 'administer' ? 'Administration note' : 'Reason'}<textarea className={input} required={editing.action !== 'administer'} name="note" maxLength={2000} /></label>
        <div className="flex gap-3"><button className={button} disabled={busy}>Save {editing.action === 'administer' ? 'administration' : editing.action === 'omit' ? 'omission' : 'cancellation'}</button><button type="button" onClick={() => setEditing(null)}>Back</button></div>
      </form>}
    </article>)}{data?.stay.doses.length === 0 && <p>No medication orders for this admission.</p>}</section>
  </main>;
}

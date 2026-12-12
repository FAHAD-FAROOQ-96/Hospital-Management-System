'use client';

import { useRef, useState } from 'react';
import { Choice, Field, Narrative, WorkflowForm, field, integer } from '@/app/(dashboard)/operations/WorkflowForm';

const optional = (form: FormData, name: string) => field(form, name).trim() || undefined;
const pkTime = (value: string) => value.length === 16 ? value + ':00+05:00' : value + '+05:00';

export default function DeliveryForm({ id, busy, run }: { id: number; busy: boolean; run: (data: object, notice: string) => Promise<boolean> }) {
  const [births, setBirths] = useState([{ key: 1, live: true }]);
  const next = useRef(2);
  return <WorkflowForm busy={busy} title="Sign and record delivery" onSubmit={form => run({
    action: 'delivery', id, method: field(form, 'method'), notes: field(form, 'notes'),
    births: births.map(({ key, live }) => {
      const time = optional(form, 'time-' + key);
      return { outcome: live ? 'LIVE_BIRTH' : 'STILLBIRTH', sex: field(form, 'sex-' + key),
        firstName: live ? optional(form, 'first-' + key) : undefined, lastName: live ? optional(form, 'last-' + key) : undefined,
        birthAt: time ? pkTime(time) : undefined, weightGrams: integer(form, 'weight-' + key) || undefined,
        notes: optional(form, 'notes-' + key) };
    }),
  }, 'Delivery recorded and live-born newborns registered.')}>
    <Choice name="method" title="Delivery method" choices={[[ 'VAGINAL', 'Vaginal'], ['ASSISTED_VAGINAL', 'Assisted vaginal'], ['CAESAREAN', 'Caesarean'], ['OTHER', 'Other']]} />
    <Narrative name="notes" title="Maternal delivery record" />
    <p className="text-sm">Enter each birth in delivery order. A blank birth time uses the server time when the record is signed.</p>
    {births.map(({ key, live }, index) => <fieldset className="space-y-2 rounded border p-3" key={key}>
      <legend className="font-medium">Birth {index + 1}</legend>
      <label className="block text-sm">Birth outcome
        <select className="block w-full rounded border bg-white p-2" value={live ? 'LIVE_BIRTH' : 'STILLBIRTH'} onChange={event => {
          const isLive = event.target.value === 'LIVE_BIRTH';
          setBirths(rows => rows.map(row => row.key === key ? { ...row, live: isLive } : row));
        }}><option value="LIVE_BIRTH">Live birth</option><option value="STILLBIRTH">Stillbirth</option></select>
      </label>
      {live && <div className="grid gap-2 sm:grid-cols-2">
        <Field name={'first-' + key} title="Newborn first name" /><Field name={'last-' + key} title="Newborn last name" />
      </div>}
      <div className="grid gap-2 sm:grid-cols-3">
        <Choice name={'sex-' + key} title="Recorded sex" choices={[[ 'OTHER', 'Other or unspecified'], ['MALE', 'Male'], ['FEMALE', 'Female']]} />
        <Field name={'time-' + key} title="Birth time (PKT)" type="datetime-local" optional />
        <Field name={'weight-' + key} title="Birth weight (g)" min={1} type="number" optional />
      </div>
      <Narrative name={'notes-' + key} title="Birth notes" optional />
      {births.length > 1 && <button type="button" className="text-blue-700 underline" onClick={() => setBirths(rows => rows.filter(row => row.key !== key))}>Remove birth {index + 1}</button>}
    </fieldset>)}
    <button type="button" className="mr-3 text-blue-700 underline" disabled={births.length >= 12} onClick={() => {
      const key = next.current++;
      setBirths(rows => [...rows, { key, live: true }]);
    }}>Add another birth</button>
  </WorkflowForm>;
}

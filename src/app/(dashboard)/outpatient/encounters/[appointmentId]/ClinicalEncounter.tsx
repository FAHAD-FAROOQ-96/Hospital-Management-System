'use client';

import { useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { button, dateTime, input, label, panel, useWorkspace } from '@/app/(dashboard)/operations/ui';
import { Choice, Field, Narrative, WorkflowForm, WorkflowStatus, field } from '@/app/(dashboard)/operations/WorkflowForm';
import { vitalFields } from '@/lib/outpatient-vital-fields';
import type { readClinical } from '@/lib/outpatient-clinical';

type Serialized<T> = T extends Date ? string : T extends object ? { [K in keyof T]: Serialized<T[K]> } : T;
type ClinicalData = Serialized<Awaited<ReturnType<typeof readClinical>>>;
type Vital = ClinicalData['vitals'][number];
type Note = NonNullable<ClinicalData['note']>;
type Run = (payload: Record<string, unknown>, message: string) => Promise<boolean>;
const sections = [
  ['subjective', 'Subjective / patient history'],
  ['objective', 'Objective / examination'],
  ['assessment', 'Assessment'],
  ['plan', 'Plan and follow-up'],
] as const;
type Section = typeof sections[number][0];

function VitalForm({ previous, busy, run, cancel }: { previous?: Vital; busy: boolean; run: Run; cancel?: () => void }) {
  return <WorkflowForm busy={busy} title={previous ? 'Save vitals correction' : 'Record vitals'} onSubmit={form => {
    const readings = Object.fromEntries(vitalFields.flatMap(({ key }) => field(form, key) !== '' ? [[key, Number(field(form, key))]] : []));
    const correction = previous ? { replacesId: previous.id, reason: field(form, 'reason') } : {};
    void run({ action: 'vitals', readings, ...correction }, previous ? 'Vitals correction saved.' : 'Vitals recorded.').then(ok => { if (ok) cancel?.(); });
  }}>
    <fieldset className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><legend className="mb-2 font-medium">{previous ? 'Correct measurement #' + previous.id : 'Measurements'}</legend>
      {vitalFields.map(({ key, label, min, max, step }) => <label key={key} className="block text-sm">{label}
        <input className={input} type="number" name={key} min={min} max={max} step={step} defaultValue={previous?.[key] ?? undefined} />
      </label>)}
    </fieldset>
    {previous && <><Narrative name="reason" title="Correction reason" /><button className="mr-3 text-blue-700 underline" type="button" onClick={cancel}>Cancel correction</button></>}
  </WorkflowForm>;
}

function DraftEditor({ note, busy, run }: { note: Note | null; busy: boolean; run: Run }) {
  const saved = Object.fromEntries(sections.map(([key]) => [key, note?.[key] ?? ''])) as Record<Section, string>;
  const [values, setValues] = useState(saved);
  const dirty = sections.some(([key]) => values[key] !== saved[key]);
  const complete = Object.values(saved).every(Boolean);
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run({ action: 'draft', version: note?.version ?? 0, sections: values }, 'Encounter draft saved.');
  }
  return <>
    <form className="space-y-2 rounded border p-3" onSubmit={save}>
      {sections.map(([key, title]) => <label className="block text-sm" key={key}>{title}
        <textarea className={input} rows={3} maxLength={8000} value={values[key]} readOnly={busy}
          onChange={event => setValues({ ...values, [key]: event.target.value })} />
      </label>)}
      <button className={button} disabled={busy || !dirty}>Save note draft</button>
    </form>
    {note && <p className="text-sm">Draft version {note.version} · Saved by {note.authorName} · {dateTime(note.updatedAt)}</p>}
    <WorkflowForm title="Sign saved encounter note" busy={busy || dirty || !complete} onSubmit={() => run({ action: 'sign', version: note?.version }, 'Encounter note signed.')}>
      <p className="text-sm">Save and review all four sections before signing. Add any later change as a signed amendment.</p>
    </WorkflowForm>
  </>;
}

export default function ClinicalEncounter({ initialData, nursing, actorId }: {
  initialData: Awaited<ReturnType<typeof readClinical>>; nursing: boolean; actorId: string;
}) {
  const path = `/api/appointments/${initialData.encounter.id}/clinical`;
  const workspace = useWorkspace<ClinicalData>(path, '', JSON.parse(JSON.stringify(initialData)) as ClinicalData);
  const { busy, message, error } = workspace;
  const data = workspace.data;
  const [correction, setCorrection] = useState<number | null>(null);
  const [vitalForm, resetVitals] = useState(0);
  const [amendForm, resetAmend] = useState(0);
  const [allergyForm, resetAllergy] = useState(0);
  const retry = useRef(new Map<string, string>());
  async function run(payload: Record<string, unknown>, notice: string) {
    if (payload.action !== 'vitals' && payload.action !== 'amend') return workspace.run(payload, notice);
    const signature = JSON.stringify(payload);
    const key = retry.current.get(signature) ?? crypto.randomUUID();
    retry.current.set(signature, key);
    const ok = await workspace.run({ ...payload, requestKey: key }, notice);
    if (ok) {
      retry.current.delete(signature);
      if (payload.action === 'vitals' && !payload.replacesId) resetVitals(value => value + 1);
      if (payload.action === 'amend') resetAmend(value => value + 1);
    }
    return ok;
  }
  if (!data) return <WorkflowStatus message={message} error={error} loading />;
  const { encounter, vitals, allergies, note } = data;
  const checkedIn = encounter.status === 'CHECKED_IN';
  const doctorCanChart = !nursing && (checkedIn || encounter.status === 'COMPLETED');
  const currentVital = vitals.find(row => row.id === correction && !row.replacedBy);
  return <main className="mx-auto max-w-5xl space-y-4 bg-slate-50 p-6 text-slate-900">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="text-2xl font-bold">{nursing ? 'Outpatient vitals' : 'Outpatient clinical record'}</h1>
      <p>{encounter.firstName} {encounter.lastName} · Appointment #{encounter.id} · {label(encounter.status)}</p></div>
      <nav className="flex gap-3 text-blue-700 underline">{nursing ? <Link href="/outpatient/vitals">Vitals queue</Link> : <>
        <Link href={`/doctor/appointments/${encounter.id}/patient`}>Appointment</Link>
        <Link href={`/doctor/patients/${encounter.patientId}/history`}>Patient history</Link></>}</nav>
    </header>
    <WorkflowStatus message={message} error={error} />
    {!nursing && <section className={panel}>
      <h2 className="text-lg font-semibold">Patient allergies</h2>
      {allergies.every(row => row.resolution) && <p>No active allergy entries recorded.</p>}
      {allergies.map(row => <article key={row.id} className="space-y-2 rounded border p-3">
        <h3 className="font-semibold">{row.substance} · {label(row.category)} · {label(row.severity)} · {row.resolution ? 'Inactive' : 'Active'}</h3>
        {row.reaction && <p className="whitespace-pre-wrap">{row.reaction}</p>}
        <p className="text-sm">Recorded by {row.actorName} · {dateTime(row.recordedAt)}</p>
        {row.resolution && <p className="whitespace-pre-wrap">Marked inactive by {row.resolution.actorName} · {dateTime(row.resolution.resolvedAt)}<br />{row.resolution.reason}</p>}
        {!row.resolution && doctorCanChart && <details><summary className="cursor-pointer text-blue-700">Mark {row.substance} inactive</summary>
          <WorkflowForm title="Mark allergy inactive" busy={busy} onSubmit={form => run({ action: 'resolve-allergy', allergyId: row.id, reason: field(form, 'reason') }, 'Allergy marked inactive.')}>
            <Narrative name="reason" title="Reason for marking inactive" />
          </WorkflowForm>
        </details>}
      </article>)}
      {doctorCanChart && <WorkflowForm key={allergyForm} title="Add allergy" busy={busy} onSubmit={form => {
        void run({ action: 'allergy', substance: field(form, 'substance'), category: field(form, 'category'), severity: field(form, 'severity'),
          reaction: field(form, 'reaction') }, 'Allergy recorded.').then(ok => { if (ok) resetAllergy(value => value + 1); });
      }}>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field name="substance" title="Allergen or substance" />
          <Choice name="category" title="Allergy category" choices={['MEDICATION', 'FOOD', 'ENVIRONMENTAL', 'OTHER'].map(value => [value, label(value)])} />
          <Choice name="severity" title="Recorded severity" choices={['UNKNOWN', 'MILD', 'MODERATE', 'SEVERE'].map(value => [value, label(value)])} />
        </div>
        <Narrative name="reaction" title="Reported reaction" optional />
      </WorkflowForm>}
    </section>}
    <section className={panel}>
      <h2 className="text-lg font-semibold">Vitals</h2>
      {!vitals.length && <p>No measurements recorded for this appointment.</p>}
      {vitals.map(row => <article className="space-y-2 border-b pb-2" key={row.id}>
        <h3 className="font-semibold">Measurement #{row.id} · {dateTime(row.recordedAt)}{row.replacedBy && ` · Corrected by measurement #${row.replacedBy.id}`}</h3>
        <p>{row.actorName} · {label(row.actorRole)}</p>
        {row.replacesId && <p>Corrects measurement #{row.replacesId} · {row.correctionReason}</p>}
        <dl className="grid gap-2 sm:grid-cols-3">{vitalFields.map(({ key, label }) => row[key] !== null && <div key={key}><dt className="text-sm text-slate-600">{label}</dt><dd className="font-medium">{row[key]}</dd></div>)}</dl>
        {!row.replacedBy && (doctorCanChart || (nursing && checkedIn && row.actorId === actorId)) &&
          <button type="button" className="text-blue-700 underline" onClick={() => setCorrection(row.id)} aria-expanded={row.id === correction}>Correct measurement #{row.id}</button>}
      </article>)}
      {currentVital && <VitalForm key={currentVital.id} busy={busy} previous={currentVital} run={run} cancel={() => setCorrection(null)} />}
      {checkedIn && <VitalForm key={`new-${vitalForm}`} busy={busy} run={run} />}
    </section>
    {!nursing && <section className={panel}>
      <h2 className="text-lg font-semibold">Encounter note</h2>
      {note?.signedAt ? <>
        <p className="font-medium">Signed by {note.signedByName} · {dateTime(note.signedAt)}</p>
        <dl className="space-y-3 rounded border p-3">{sections.map(([key, title]) => <div key={key}>
          <dt className="font-medium">{title}</dt><dd className="whitespace-pre-wrap">{note[key]}</dd>
        </div>)}</dl>
        <h3 className="font-semibold">Signed amendments</h3>
        {!note.amendments.length && <p>No amendments recorded.</p>}
        {note.amendments.map(row => <article className="space-y-2 rounded border p-3" key={row.id}>
          <h4 className="font-medium">Amendment #{row.id} · {row.signerName} · {dateTime(row.signedAt)}</h4>
          <p>Reason · {row.reason}</p><p className="whitespace-pre-wrap">{row.content}</p>
        </article>)}
        {doctorCanChart && <WorkflowForm key={amendForm} title="Sign and add amendment" busy={busy} onSubmit={form =>
          run({ action: 'amend', reason: field(form, 'reason'), content: field(form, 'content') }, 'Signed amendment added.')}>
          <Narrative name="reason" title="Amendment reason" /><Narrative name="content" title="Amendment text" />
        </WorkflowForm>}
      </> : doctorCanChart ? <DraftEditor key={note?.version ?? 0} note={note} busy={busy} run={run} /> : <p>Check in the appointment to start charting.</p>}
    </section>}
  </main>;
}

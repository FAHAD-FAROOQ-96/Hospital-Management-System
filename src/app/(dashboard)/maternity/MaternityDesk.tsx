'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Choice, Field, Narrative, WorkflowForm, WorkflowStatus, field, integer } from '@/app/(dashboard)/operations/WorkflowForm';
import { button, dateTime, input, label, panel, useWorkspace } from '@/app/(dashboard)/operations/ui';
import DeliveryForm from './DeliveryForm';

type Name = { id: number; firstName: string | null; lastName: string | null };
type Birth = { id: number; sequence: number; newborn: Name | null; birthAt: string; outcome: string; sex: string; weightGrams: number | null; note: string | null };
type Entry = { id: number; kind: string; actorName: string; recordedAt: string; birthId: number | null; details: string };
type Case = { id: number; patient: Name; doctor: { name: string | null }; nurse: { name: string }; nurseId: string;
  appointmentId: number | null; intakeStayId: number | null; labourStayId: number | null; dueOn: string | null; status: string; openedAt: string;
  births: Birth[]; entries?: Entry[] };
type Filters = { id?: string; appointmentId?: string; stayId?: string; history?: string };
const patientName = (row: Name) => [row.firstName, row.lastName].filter(Boolean).join(' ') || `Patient #${row.id}`;

export default function MaternityDesk({ doctor, filters }: { doctor: boolean; filters: Filters }) {
  const query = new URLSearchParams(Object.entries(filters).filter((row): row is [string, string] => typeof row[1] === 'string'));
  const workspace = useWorkspace<{ cases: Case[]; nurses: { id: string; name: string }[] }>('/api/maternity', '?' + query);
  const { data, busy, message, error } = workspace;
  const [retry, setRetry] = useState<{ signature: string; key: string } | null>(null);
  const [version, refreshForms] = useState(0);
  async function run(payload: object, notice: string) {
    const signature = JSON.stringify(payload);
    const requestKey = retry?.signature === signature ? retry.key : crypto.randomUUID();
    setRetry({ signature, key: requestKey });
    const saved = await workspace.run({ ...payload, requestKey }, notice);
    if (saved) { setRetry(null); refreshForms(value => value + 1); }
    return saved;
  }
  const nurses = data?.nurses.map(({ id, name }): [string, string] => [id, name]) ?? [];
  return <main className="mx-auto max-w-5xl space-y-4 bg-slate-50 p-6 text-slate-900">
    <header><h1 className="text-2xl font-bold">Maternity care</h1>
      <nav className="flex flex-wrap gap-4 text-blue-700 underline"><Link href="/maternity">Open cases</Link><Link href="/maternity?history=1">Closed cases</Link><Link href="/care">Inpatient care</Link></nav>
    </header>
    <form action="/maternity" className="flex items-end gap-2"><Field name="id" title="Maternity case number" type="number" min={1} value={filters.id} />
      <button className={button}>Find case</button></form>
    <WorkflowStatus message={message} error={error} loading={!data} />
    {doctor && !filters.id && !filters.history && (nurses.length > 0 ? <details className={panel} open={!!(filters.stayId || filters.appointmentId)}>
      <summary className="font-semibold">Open maternity case</summary>
      <WorkflowForm key={version} busy={busy} title="Create maternity case" onSubmit={form => run({
        action: 'open', encounter: field(form, 'encounter'), encounterId: integer(form, 'encounterId'), nurseId: field(form, 'nurse'),
        dueOn: field(form, 'due') || undefined, notes: field(form, 'notes'),
      }, 'Maternity case opened.')}>
        <Choice name="encounter" title="Linked encounter type" value={filters.stayId ? 'STAY' : 'APPOINTMENT'}
          choices={[[ 'APPOINTMENT', 'Checked-in or completed appointment'], ['STAY', 'Active inpatient admission']]} />
        <Field name="encounterId" title="Linked encounter number" type="number" min={1} value={filters.stayId ?? filters.appointmentId} />
        <Choice name="nurse" title="Assigned nurse" choices={nurses} />
        <Field name="due" title="Estimated due date" type="date" optional />
        <Narrative name="notes" title="Initial maternity assessment" />
      </WorkflowForm>
    </details> : data && <p>An active nurse is required to open a maternity case.</p>)}
    {data?.cases.length === 0 && <p>No maternity cases found.</p>}
    {data?.cases.map(row => <article className={panel} key={row.id}>
      <h2 className="text-lg font-semibold"><Link className="text-blue-700 underline" href={`/maternity?id=${row.id}`}>Case #{row.id}</Link> · {patientName(row.patient)} · {label(row.status)}</h2>
      <p>Patient #{row.patient.id} · Opened {dateTime(row.openedAt)}{row.dueOn && ` · Estimated due ${row.dueOn}`}</p>
      <p>Doctor {row.doctor.name ?? '—'} · Nurse {row.nurse.name}</p>
      <nav className="flex flex-wrap gap-3 text-blue-700 underline">
        {doctor && row.appointmentId && <Link href={`/doctor/appointments/${row.appointmentId}/patient`}>Intake appointment #{row.appointmentId}</Link>}
        {row.intakeStayId && <Link href={`/care/${row.intakeStayId}`}>Intake admission #{row.intakeStayId}</Link>}
        {row.labourStayId && <Link href={`/care/${row.labourStayId}`}>Labour admission #{row.labourStayId}</Link>}
      </nav>
      {row.entries && <>
        {!!row.births.length && <section className="space-y-2"><h3 className="font-semibold">Birth and newborn records</h3>
          {row.births.map(baby => <div key={baby.id} className="rounded border p-3">
            <p className="font-medium">Birth {baby.sequence} · {label(baby.outcome)} · {dateTime(baby.birthAt)}</p>
            {baby.newborn && <p>{patientName(baby.newborn)} · Newborn patient #{baby.newborn.id}</p>}
            <p>{label(baby.sex)}{baby.weightGrams && ` · ${baby.weightGrams} g`}</p>
            {baby.note && <p className="whitespace-pre-wrap">{baby.note}</p>}
          </div>)}
        </section>}
        <section className="space-y-2"><h3 className="font-semibold">Clinical timeline</h3>
          <ol className="space-y-2">{row.entries.map(entry => {
            const info = JSON.parse(entry.details) as { notes?: string; disposition?: string; method?: string; appointmentId?: number;
              weightKg?: number; weightGrams?: number; systolic?: number; diastolic?: number };
            const child = row.births.find(baby => baby.id === entry.birthId);
            return <li className="rounded border p-3" key={entry.id}>
              <p className="font-medium">{entry.kind === 'OPEN' ? 'Initial assessment' : label(entry.kind)} · {entry.actorName} · {dateTime(entry.recordedAt)}</p>
              {child?.newborn && <p>Newborn patient #{child.newborn.id} · {patientName(child.newborn)}</p>}
              {info.appointmentId && <p>Appointment #{info.appointmentId}</p>}
              {info.weightKg && <p>Weight {info.weightKg} kg</p>}{info.weightGrams && <p>Weight {info.weightGrams} g</p>}
              {info.systolic !== undefined && <p>Blood pressure {info.systolic}/{info.diastolic} mmHg</p>}
              {info.disposition && <p>{label(info.disposition)}</p>}{info.method && <p>Delivery method · {label(info.method)}</p>}
              {info.notes && <p className="whitespace-pre-wrap">{info.notes}</p>}
            </li>;
          })}</ol>
        </section>
        <div key={version} className="space-y-3">
          {doctor && row.status !== 'CLOSED' && <details><summary>Change assigned nurse</summary>
            <WorkflowForm busy={busy} title="Save nurse assignment" onSubmit={form => run({ action: 'assign-nurse', id: row.id, nurseId: field(form, 'nurse') }, 'Nurse assignment saved.')}>
              <Choice name="nurse" title="Assigned nurse" choices={nurses} value={row.nurseId} />
            </WorkflowForm>
          </details>}
          {row.status === 'ANTENATAL' && <>
            <details><summary>Record antenatal assessment</summary><WorkflowForm busy={busy} title="Save antenatal assessment" onSubmit={form => run({
              action: 'antenatal', id: row.id, appointmentId: integer(form, 'appointment') || undefined,
              weightKg: integer(form, 'weight') || undefined,
              systolic: field(form, 'systolic') !== '' ? integer(form, 'systolic') : undefined,
              diastolic: field(form, 'diastolic') !== '' ? integer(form, 'diastolic') : undefined,
              notes: field(form, 'notes'),
            }, 'Antenatal assessment saved.')}>
              <Field name="appointment" title="Antenatal appointment number" type="number" min={1} optional />
              <div className="grid gap-2 sm:grid-cols-3">
                <label className="block text-sm">Maternal weight (kg)<input className={input} name="weight" type="number" min="0.1" step="0.1" /></label>
                <Field name="systolic" title="Systolic BP (mmHg)" type="number" min={0} optional />
                <Field name="diastolic" title="Diastolic BP (mmHg)" type="number" min={0} optional />
              </div><Narrative name="notes" title="Antenatal assessment and follow-up" />
            </WorkflowForm></details>
            {doctor && <details><summary>Start labour record</summary><WorkflowForm busy={busy} title="Start labour" onSubmit={form =>
              run({ action: 'labour-start', id: row.id, stayId: integer(form, 'stay'), notes: field(form, 'notes') }, 'Labour record opened.')}>
              <Field name="stay" title="Labour admission number" value={row.intakeStayId ?? undefined} type="number" min={1} />
              <Narrative name="notes" title="Labour admission assessment" />
            </WorkflowForm></details>}
          </>}
          {row.status === 'LABOUR' && <>
            <details><summary>Record labour progress</summary><WorkflowForm busy={busy} title="Save labour progress" onSubmit={form =>
              run({ action: 'labour-note', id: row.id, notes: field(form, 'notes') }, 'Labour progress saved.')}>
              <Narrative name="notes" title="Labour progress and observations" />
            </WorkflowForm></details>
            {doctor && <details><summary>Record delivery and newborns</summary><DeliveryForm id={row.id} busy={busy} run={run} /></details>}
          </>}
          {row.status === 'POSTNATAL' && <>
            <details><summary>Record maternal postnatal assessment</summary><WorkflowForm busy={busy} title="Save maternal postnatal assessment" onSubmit={form =>
              run({ action: 'maternal-postnatal', id: row.id, notes: field(form, 'notes') }, 'Maternal postnatal assessment saved.')}>
              <Narrative name="notes" title="Maternal assessment and follow-up" />
            </WorkflowForm></details>
            {row.births.some(baby => baby.newborn) && <details><summary>Record newborn follow-up</summary><WorkflowForm busy={busy} title="Save newborn assessment" onSubmit={form =>
              run({ action: 'newborn-postnatal', id: row.id, birthId: integer(form, 'birth'), weightGrams: integer(form, 'weight') || undefined,
                notes: field(form, 'notes') }, 'Newborn assessment saved.')}>
              <Choice name="birth" title="Registered newborn" choices={row.births.flatMap(baby => baby.newborn ? [[baby.id, patientName(baby.newborn) + ' · Patient #' + baby.newborn.id]] : [])} />
              <Field name="weight" title="Follow-up weight (g)" type="number" min={1} optional />
              <Narrative name="notes" title="Newborn assessment and follow-up" />
            </WorkflowForm></details>}
          </>}
          {doctor && row.status !== 'CLOSED' && <details><summary>Close maternity case</summary><WorkflowForm busy={busy} title="Close case" onSubmit={form =>
            run({ action: 'close', id: row.id, disposition: field(form, 'disposition'), notes: field(form, 'notes') }, 'Maternity case closed.')}>
            <Choice name="disposition" title="Case disposition" choices={row.status === 'LABOUR' ? [['TRANSFERRED','Transferred']] :
              [row.status === 'POSTNATAL' ? ['FOLLOW_UP_COMPLETE','Follow-up complete'] : ['PREGNANCY_ENDED','Pregnancy ended'], ['TRANSFERRED','Transferred'], ['OTHER','Other']]} />
            <Narrative name="notes" title="Closure reason and handoff" />
          </WorkflowForm></details>}
        </div>
      </>}
    </article>)}
  </main>;
}

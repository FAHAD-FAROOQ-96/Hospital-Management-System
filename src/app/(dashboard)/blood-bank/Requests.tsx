'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Choice, Field, Narrative, WorkflowForm, field, integer } from '@/app/(dashboard)/operations/WorkflowForm';
import { bloodComponents, bloodGroups } from '@/lib/blood-bank-fields';
import { dateTime, label, panel } from '@/app/(dashboard)/operations/ui';
import { Activity, pkTime, unitLabel, type Event, type Run, type Unit } from './shared';

type Test = { id: number; unit: Unit; outcome: string; recipientGroup: string; specimenRef: string; reportRef: string;
  actorName: string; recordedAt: string; validUntil: string | null; notes: string };
type Request = { id: number; patient: { id: number; firstName: string | null; lastName: string | null };
  status: string; component: string; indication: string; appointmentId: number | null; careStayId: number | null; unit: Unit | null;
  startedAt: string | null; endedAt: string | null; doctor: { name: string | null }; nurse: { name: string }; tests?: Test[]; events?: Event[] };
export type RequestView = { requests: Request[]; nurses: { id: string; name: string }[]; available: Unit[] };

function TestForm({ id, units, busy, run }: { id: number; units: Unit[]; busy: boolean; run: Run }) {
  const [compatible, setCompatible] = useState(false);
  return <WorkflowForm busy={busy} title="Save compatibility result" onSubmit={form => run({
    action: 'test', id, unitId: integer(form, 'unit'), specimenRef: field(form, 'sample'), reportRef: field(form, 'report'),
    outcome: field(form, 'outcome'), recipientGroup: field(form, 'group'),
    validUntil: field(form, 'valid') ? pkTime(field(form, 'valid')) : undefined, notes: field(form, 'notes'),
  }, 'Compatibility result saved.')}>
    <Choice name="unit" title="Candidate unit" choices={units.map(row => [row.id, unitLabel(row)])} />
    <Field name="sample" title="Recipient specimen reference" /><Field name="report" title="Laboratory report reference" />
    <Choice name="group" title="Laboratory-recorded recipient group" choices={bloodGroups.map(value => [value, value])} />
    <label className="block text-sm">Laboratory outcome<select className="block w-full rounded border p-2" name="outcome" required defaultValue=""
      onChange={event => setCompatible(event.target.value === 'COMPATIBLE')}>
      <option value="">Choose result</option><option value="COMPATIBLE">Compatible</option><option value="INCOMPATIBLE">Incompatible</option>
      <option value="INCONCLUSIVE">Inconclusive</option>
    </select></label>
    {compatible && <Field name="valid" title="Compatibility valid until (PKT)" type="datetime-local" />}
    <Narrative name="notes" title="Laboratory notes" />
  </WorkflowForm>;
}

export default function Requests({ data, busy, run, role, filters }: { data: RequestView; busy: boolean; run: Run; role: string;
  filters: { id?: string; appointmentId?: string; stayId?: string; history?: string } }) {
  const lab = role === 'LAB_TECHNICIAN', doctor = role === 'DOCTOR', nurse = role === 'NURSE';
  return <>
    {doctor && !filters.id && !filters.history && (data.nurses.length ? <details className={panel} open={!!(filters.stayId || filters.appointmentId)}>
      <summary className="font-semibold">Request a transfusion</summary><WorkflowForm busy={busy} title="Request blood unit" onSubmit={form => run({
        action: 'request', encounter: field(form, 'encounter'), encounterId: integer(form, 'encounterId'), nurseId: field(form, 'nurse'),
        component: field(form, 'component'), indication: field(form, 'indication'),
      }, 'Blood unit requested.')}>
        <Choice name="encounter" title="Encounter type" value={filters.stayId ? 'STAY' : 'APPOINTMENT'} choices={[[ 'APPOINTMENT', 'Checked-in appointment'], ['STAY', 'Active care stay']]} />
        <Field name="encounterId" title="Encounter number" type="number" min={1} value={filters.stayId ?? filters.appointmentId} />
        <Choice name="nurse" title="Assigned nurse" choices={data.nurses.map(row => [row.id, row.name])} />
        <Choice name="component" title="Requested component" choices={bloodComponents.map(value => [value, label(value)])} />
        <Narrative name="indication" title="Clinical indication" />
      </WorkflowForm></details> : <p>An active nurse is required to request a unit.</p>)}
    {data.requests.length === 0 && <p>No transfusion requests found.</p>}
    {data.requests.map(row => {
      const units = data.available.filter(unit => unit.component === row.component);
      const actions: [string, string][] = [];
      if ((doctor || lab) && ['REQUESTED', 'RESERVED'].includes(row.status)) actions.push(['cancel', 'Cancel request']);
      if (lab && row.status === 'RESERVED') actions.push(['release-reservation', 'Release reservation'], ['issue', 'Issue blood unit']);
      if (lab && row.status === 'ISSUED') actions.push(['return', 'Return unused issued unit to quarantine']);
      if (nurse && row.status === 'IN_PROGRESS') actions.push(['complete', 'Complete transfusion'], ['stop', 'Stop transfusion']);
      if ((nurse || doctor) && ['IN_PROGRESS', 'COMPLETED', 'STOPPED'].includes(row.status)) actions.push(['reaction', 'Record reaction']);
      return <article className={panel} key={row.id}>
        <h2 className="text-lg font-semibold"><Link className="text-blue-700 underline" href={`/blood-bank?id=${row.id}`}>Request #{row.id}</Link> · {label(row.component)} · {label(row.status)}</h2>
        <p>{row.patient.firstName} {row.patient.lastName} · Patient #{row.patient.id} · {row.careStayId ? `Care stay #${row.careStayId}` : `Appointment #${row.appointmentId}`}</p>
        <p>Doctor {row.doctor.name ?? '—'} · Nurse {row.nurse.name}</p><p className="whitespace-pre-wrap">{row.indication}</p>
        {row.unit && <p>Assigned unit · {unitLabel(row.unit)}</p>}
        {row.startedAt && <p>Started {dateTime(row.startedAt)}{row.endedAt && ` · Ended ${dateTime(row.endedAt)}`}</p>}
        {row.events && <>
          {!!row.tests?.length && <section><h3 className="font-semibold">Compatibility reports</h3>
            {row.tests.map(test => <article className="rounded border p-2" key={test.id}>
              <p className="font-medium">{test.unit.identifier} · {label(test.outcome)} · Recipient group {test.recipientGroup}</p>
              <p>Specimen {test.specimenRef} · Report {test.reportRef} · {test.actorName} · {dateTime(test.recordedAt)}</p>
              {test.validUntil && <p>Valid until {dateTime(test.validUntil)}</p>}<p className="whitespace-pre-wrap">{test.notes}</p>
            </article>)}
          </section>}
          <Activity events={row.events} title="Transfusion timeline" />
          {lab && row.status === 'REQUESTED' && (units.length > 0 ? <details><summary>Record compatibility result</summary>
            <TestForm id={row.id} units={units} busy={busy} run={run} /></details> : <p>No available unexpired units for this component.</p>)}
          {nurse && row.status === 'ISSUED' && <details><summary>Verify and start transfusion</summary>
            <WorkflowForm busy={busy} title="Start transfusion" onSubmit={form => run({ action: 'start', id: row.id,
              verifiedPatientId: integer(form, 'patient'), verifiedUnit: field(form, 'unit'), notes: field(form, 'notes') }, 'Transfusion started.')}>
              <Field name="patient" title="Verified patient number" type="number" min={1} /><Field name="unit" title="Verified unit identifier" />
              <Narrative name="notes" title="Bedside verification and start notes" />
            </WorkflowForm></details>}
          {actions.map(([action, title]) => <details key={action}><summary>{title}</summary>
            <WorkflowForm busy={busy} title={title} onSubmit={form => run({ action, id: row.id, notes: field(form, 'notes') }, `${title} recorded.`)}>
              <Narrative name="notes" title={action === 'reaction' ? 'Observed reaction and actions taken' : 'Notes and reason'} />
            </WorkflowForm></details>)}
        </>}
      </article>;
    })}
  </>;
}

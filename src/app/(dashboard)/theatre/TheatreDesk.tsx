'use client';

import Link from 'next/link';
import { Choice, Field, Narrative, WorkflowForm, WorkflowStatus, field, integer } from '@/app/(dashboard)/operations/WorkflowForm';
import { button, dateTime, label, panel, pkInput, useWorkspace } from '@/app/(dashboard)/operations/ui';
import PerioperativeForms from './PerioperativeForms';

type Room = { id: number; name: string; enabled: boolean };
type Staff = { name: string | null; userId: string | null };
type TimelineEntry = { id: number; kind: string; actorName: string; recordedAt: string; details: string };
type TheatreCase = { id: number; theatreId: number; surgeonId: number; anaesthetistId: number | null; nurseId: string;
  appointmentId: number | null; careStayId: number | null; patientId: number; procedure: string; priority: string; status: string;
  startsAt: string; endsAt: string; startedAt: string | null; recoveryAt: string | null; completedAt: string | null;
  theatre: { name: string }; patient: { firstName: string | null; lastName: string | null };
  surgeon: Staff; anaesthetist: Staff | null; nurse: { name: string }; events?: TimelineEntry[] };
type Workspace = { cases: TheatreCase[]; rooms: Room[]; doctors: { id: number; name: string | null }[]; nurses: { id: string; name: string }[] };
type Filters = { id?: string; appointmentId?: string; stayId?: string; history?: string };

function slotFromForm(form: FormData) {
  return { theatreId: integer(form, 'theatre'), surgeonId: integer(form, 'surgeon'), anaesthetistId: integer(form, 'anaesthetist') || undefined,
    nurseId: field(form, 'nurse'), startsAt: field(form, 'start') + ':00+05:00', endsAt: field(form, 'end') + ':00+05:00',
    procedure: field(form, 'procedure'), priority: field(form, 'priority') };
}

function SlotFields({ data, current }: { data: Workspace; current?: TheatreCase }) {
  return <div className="grid gap-2 sm:grid-cols-2">
    <Choice name="theatre" title="Theatre" value={current?.theatreId} choices={data.rooms.filter(room => room.enabled).map(room => [room.id, room.name])} />
    <Field name="procedure" title="Planned procedure" value={current?.procedure} />
    <Choice name="surgeon" title="Lead surgeon" value={current?.surgeonId} choices={data.doctors.map(doctor => [doctor.id, doctor.name ?? `Doctor #${doctor.id}`])} />
    <Choice name="anaesthetist" title="Anaesthetist" value={current?.anaesthetistId ?? 0} choices={[[0, 'No anaesthetist assigned'], ...data.doctors.map((doctor): [number, string] => [doctor.id, doctor.name ?? `Doctor #${doctor.id}`])]} />
    <Choice name="nurse" title="Theatre nurse" value={current?.nurseId} choices={data.nurses.map(nurse => [nurse.id, nurse.name])} />
    <Choice name="priority" title="Case priority" value={current?.priority} choices={['ELECTIVE', 'URGENT', 'EMERGENCY'].map(value => [value, label(value)])} />
    <Field name="start" type="datetime-local" title="Scheduled start (PKT)" value={pkInput(current?.startsAt)} />
    <Field name="end" type="datetime-local" title="Scheduled end (PKT)" value={pkInput(current?.endsAt)} />
  </div>;
}

function EventDetails({ event }: { event: TimelineEntry }) {
  const details = JSON.parse(event.details) as Record<string, string | number | boolean | null | Record<string, string | number | null>>;
  if (event.kind === 'SCHEDULE' || event.kind === 'RESCHEDULE') {
    const previous = details.previous;
    const updated = details.updated ?? details;
    return <div className="text-sm">{previous && typeof previous === 'object' && <p>Previous · {String(previous.procedure)} · {dateTime(String(previous.startsAt))} to {dateTime(String(previous.endsAt))}</p>}
      {updated && typeof updated === 'object' && <p>Booked · {String(updated.procedure)} · {dateTime(String(updated.startsAt))} to {dateTime(String(updated.endsAt))}</p>}
      {typeof details.reason === 'string' && <p className="whitespace-pre-wrap">{details.reason}</p>}</div>;
  }
  return <dl className="space-y-1 text-sm">{Object.entries(details).map(([key, value]) => <div key={key}>
    <dt className="font-medium">{label(key.replace(/([A-Z])/g, ' $1'))}</dt><dd className="whitespace-pre-wrap">{value === true ? 'Verified' : String(value ?? '')}</dd>
  </div>)}</dl>;
}

export default function TheatreDesk({ actorId, role, filters }: { actorId: string; role: string; filters: Filters }) {
  const query = new URLSearchParams(Object.entries(filters).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
  const { data, busy, error, message, run } = useWorkspace<Workspace>('/api/theatre', '?' + query);
  const manager = ['ADMIN', 'SUPER_ADMIN'].includes(role);
  const canSchedule = !!data?.rooms.some(room => room.enabled) && !!data?.doctors.length && !!data?.nurses.length;
  function roomForm(room?: Room) {
    return <WorkflowForm key={room?.id ?? 'new'} title={room ? 'Save theatre' : 'Add theatre'} busy={busy} onSubmit={form =>
      run({ action: 'room', id: room?.id, name: field(form, 'name'), enabled: field(form, 'enabled') === 'yes' }, 'Theatre saved.')}>
      <Field name="name" title="Theatre name" value={room?.name} />
      <Choice name="enabled" title="Accepts bookings" value={room?.enabled === false ? 'no' : 'yes'} choices={[[ 'yes', 'Yes'], ['no', 'No']]} />
    </WorkflowForm>;
  }
  return <main className="mx-auto max-w-6xl space-y-4 bg-slate-50 p-6 text-slate-900">
    <header className="space-y-2"><h1 className="text-2xl font-bold">Operating theatre</h1>
      <nav className="flex flex-wrap gap-4 text-blue-700 underline">
        <Link href="/theatre">Open cases</Link><Link href="/theatre?history=1">Completed and cancelled cases</Link>
        <Link href="/care">Emergency and inpatient care</Link>
      </nav>
    </header>
    <form action="/theatre" className="flex items-end gap-2"><Field name="id" title="Theatre case number" type="number" min={1} value={filters.id} />
      <button className={button}>Find case</button></form>
    <WorkflowStatus error={error} message={message} loading={!data} />
    {manager && !filters.id && <details className={panel}><summary className="font-semibold">Manage theatre rooms</summary>
      <div className="grid gap-3 sm:grid-cols-2">{roomForm()}{data?.rooms.map(room => roomForm(room))}</div>
    </details>}
    {manager && !filters.id && !filters.history && (canSchedule && data ? <details className={panel} open={!!(filters.stayId || filters.appointmentId)}>
      <summary className="font-semibold">Schedule a procedure</summary>
      <WorkflowForm busy={busy} title="Book theatre case" onSubmit={form => run({ action: 'schedule', ...slotFromForm(form),
        encounter: field(form, 'encounter'), encounterId: integer(form, 'encounterId') }, 'Theatre case booked.')}>
        <Choice name="encounter" title="Linked encounter type" value={filters.stayId ? 'STAY' : 'APPOINTMENT'} choices={[[ 'APPOINTMENT', 'Clinic appointment'], ['STAY', 'Inpatient admission']]} />
        <Field name="encounterId" title="Linked encounter number" min={1} type="number" value={filters.stayId ?? filters.appointmentId} />
        <SlotFields data={data} />
      </WorkflowForm>
    </details> : data && <p>Scheduling requires an enabled theatre, an active doctor, and an active nurse.</p>)}
    {data?.cases.length === 0 && <p>No theatre cases found.</p>}
    {data?.cases.map(row => {
      const job = actorId === row.surgeon.userId ? 'surgeon' : actorId === row.anaesthetist?.userId ? 'anaesthetist' : actorId === row.nurseId ? 'nurse' : null;
      return <article className={panel} key={row.id}>
        <h2 className="text-lg font-semibold"><Link href={`/theatre?id=${row.id}`} className="text-blue-700 underline">Case #{row.id}</Link> · {row.procedure} · {label(row.status)}</h2>
        <p>{row.patient.firstName} {row.patient.lastName} · Patient #{row.patientId} · {row.careStayId ? `Admission #${row.careStayId}` : `Appointment #${row.appointmentId}`}</p>
        <p>{row.theatre.name} · {dateTime(row.startsAt)} to {dateTime(row.endsAt)} (PKT) · {label(row.priority)}</p>
        <p>Surgeon {row.surgeon.name ?? '—'} · Nurse {row.nurse.name}{row.anaesthetist && ` · Anaesthetist ${row.anaesthetist.name ?? '—'}`}</p>
        {row.startedAt && <p>Started {dateTime(row.startedAt)}{row.recoveryAt && ` · Recovery ${dateTime(row.recoveryAt)}`}{row.completedAt && ` · Handoff ${dateTime(row.completedAt)}`}</p>}
        {row.events && <>
          <h3 className="font-semibold">{manager ? 'Scheduling history' : 'Perioperative record'}</h3>
          <ol className="space-y-2">{row.events.map(event => <li className="rounded border p-3" key={event.id}>
            <p className="font-medium">{label(event.kind)} · {event.actorName} · {dateTime(event.recordedAt)}</p><EventDetails event={event} />
          </li>)}</ol>
          {manager && row.status === 'SCHEDULED' && canSchedule && <details><summary>Reschedule or change team</summary>
            <WorkflowForm title="Save rescheduled case" busy={busy} onSubmit={form => run({ action: 'reschedule', id: row.id,
              ...slotFromForm(form), reason: field(form, 'reason') }, 'Case rescheduled.')}>
              <SlotFields data={data!} current={row} /><Narrative name="reason" title="Reason for rescheduling" />
            </WorkflowForm>
          </details>}
          {manager && ['SCHEDULED', 'PREPARED'].includes(row.status) && <details><summary>Cancel case</summary>
            <WorkflowForm title="Confirm cancellation" busy={busy} onSubmit={form => run({ action: 'cancel', id: row.id, reason: field(form, 'reason') }, 'Case cancelled.')}>
              <Narrative name="reason" title="Cancellation reason" />
            </WorkflowForm>
          </details>}
          {job && !manager && <PerioperativeForms id={row.id} status={row.status} job={job} logged={row.events.map(event => event.kind)}
            hasAnaesthetist={row.anaesthetistId !== null} busy={busy} run={run} />}
        </>}
      </article>;
    })}
  </main>;
}

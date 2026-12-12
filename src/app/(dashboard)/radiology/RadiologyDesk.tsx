'use client';

import Link from 'next/link';
import { dateTime, label, panel, pkInput, useWorkspace } from '@/app/(dashboard)/operations/ui';
import { Choice, Field, Narrative, WorkflowForm, WorkflowStatus, field, integer } from '@/app/(dashboard)/operations/WorkflowForm';
import { formatPkr } from '@/lib/money';

type Name = { firstName: string | null; lastName: string | null };
type Order = {
  id: number; appointmentId: number | null; careStayId: number | null; doctor: { name: string }; study: string; modality: string;
  status: string; priority: string; indication: string; scheduledAt: string | null; performedAt: string | null; accession: string | null;
  studyUrl: string | null; findings: string | null; impression: string | null; releasedAt: string | null; releasedByName: string | null;
  priceMinor: number | null; appointment: Name | null; careStay: { patient: Name } | null;
  events?: { id: number; action: string; actorName: string; note: string | null; createdAt: string }[];
};

export default function RadiologyDesk({ role, orderId, visitId, stayId }: { role: string; orderId?: string; visitId?: string; stayId?: string }) {
  const { data, busy, message, error, run } = useWorkspace<Order[]>('/api/diagnostics/imaging', orderId ? '?' + new URLSearchParams({ id: orderId }) : '');
  const doctor = role === 'DOCTOR';
  const reader = role === 'RADIOLOGIST';
  const manager = ['ADMIN', 'SUPER_ADMIN'].includes(role);
  return <main className="mx-auto max-w-5xl space-y-4 bg-slate-50 p-6 text-slate-900">
    <header className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">Radiology and imaging</h1><div className="flex gap-4 text-blue-700"><Link href="/">Home</Link>{orderId && <Link href="/radiology">Imaging queue</Link>}</div></header>
    {doctor && <WorkflowForm title="Order study" busy={busy} onSubmit={form => run({ action: 'order', encounter: field(form, 'encounter'), encounterId: integer(form, 'encounterId'), modality: field(form, 'modality'), study: field(form, 'study'), indication: field(form, 'indication'), priority: field(form, 'priority') }, 'Imaging study ordered.')}>
      <Choice name="encounter" title="Encounter type" value={stayId ? 'INPATIENT' : 'VISIT'} choices={[[ 'VISIT', 'Appointment'], ['INPATIENT', 'Inpatient or emergency episode']]} />
      <Field name="encounterId" title="Encounter number" type="number" min={1} value={stayId ?? visitId} />
      <Choice name="modality" title="Modality" choices={['XRAY', 'ULTRASOUND', 'CT', 'MRI', 'MAMMOGRAPHY', 'OTHER'].map(value => [value, value === 'XRAY' ? 'X-ray' : value])} />
      <Field name="study" title="Requested study" /><Narrative name="indication" title="Clinical indication" />
      <Choice name="priority" title="Priority" choices={['ROUTINE', 'URGENT', 'STAT'].map(value => [value, label(value)])} />
    </WorkflowForm>}
    <WorkflowStatus message={message} error={error} loading={!data} />
    {data?.length === 0 && <p>No imaging orders found.</p>}
    {data?.map(order => {
      const name = order.appointment ?? order.careStay?.patient;
      const waiting = ['ORDERED', 'SCHEDULED'].includes(order.status);
      return <article className={panel} key={order.id}>
        <h2 className="text-lg font-semibold"><Link className="text-blue-700 underline" href={`/radiology?id=${order.id}`}>Study #{order.id}</Link> · {order.study} · {label(order.status)}</h2>
        <p>{name?.firstName} {name?.lastName} · {order.modality} · {label(order.priority)} · {order.doctor.name}</p>
        <p>{order.appointmentId ? `Appointment #${order.appointmentId}` : `Episode #${order.careStayId}`} · {order.indication}</p>
        {order.scheduledAt && <p>Scheduled {dateTime(order.scheduledAt)} (PKT)</p>}
        {order.performedAt && <p>Performed {dateTime(order.performedAt)}{order.accession && ` · Accession ${order.accession}`}</p>}
        {order.studyUrl && <a className="text-blue-700 underline" href={order.studyUrl} target="_blank" rel="noopener noreferrer">Open study viewer</a>}
        {order.releasedAt && <div className="space-y-2"><p>Released by {order.releasedByName} · {dateTime(order.releasedAt)}</p><h3 className="font-medium">Findings</h3><p className="whitespace-pre-wrap">{order.findings}</p><h3 className="font-medium">Impression</h3><p className="whitespace-pre-wrap">{order.impression}</p></div>}
        {waiting && !doctor && <div className="grid gap-2 sm:grid-cols-3">
          <WorkflowForm title="Schedule study" busy={busy} onSubmit={form => run({ action: 'schedule', id: order.id, scheduledAt: field(form, 'at') + ':00+05:00' }, 'Study scheduled.')}>
            <Field name="at" title="Study time (PKT)" type="datetime-local" value={pkInput(order.scheduledAt ?? undefined)} />
          </WorkflowForm>
          <WorkflowForm title="Mark performed" busy={busy} onSubmit={form => run({ action: 'perform', id: order.id, accession: field(form, 'accession'), studyUrl: field(form, 'url') }, 'Study marked performed.')}>
            <Field name="accession" title="Accession number" /><Field name="url" title="HTTPS study viewer link" type="url" optional />
          </WorkflowForm>
          <WorkflowForm title="Cancel study" busy={busy} onSubmit={form => run({ action: 'cancel', id: order.id, note: field(form, 'note') }, 'Study cancelled.')}>
            <Narrative name="note" title="Cancellation reason" />
          </WorkflowForm>
        </div>}
        {reader && ['PERFORMED', 'DRAFT'].includes(order.status) && <WorkflowForm title="Save report draft" busy={busy} onSubmit={form => run({ action: 'draft', id: order.id, findings: field(form, 'findings'), impression: field(form, 'impression') }, 'Report draft saved.')}>
          <Narrative name="findings" title="Findings" value={order.findings} /><Narrative name="impression" title="Impression" value={order.impression} />
        </WorkflowForm>}
        {reader && order.status === 'DRAFT' && <WorkflowForm title="Sign and release saved report" busy={busy} onSubmit={() => run({ action: 'release', id: order.id }, 'Report released.')} />}
        {manager && order.status !== 'CANCELLED' && <WorkflowForm title="Save imaging charge" busy={busy} onSubmit={form => run({ action: 'price', id: order.id, priceMinor: integer(form, 'price') }, 'Charge saved.')}>
          <Field name="price" title="Price in paisa" type="number" min={0} value={order.priceMinor ?? undefined} />{order.priceMinor !== null && <p>{formatPkr(order.priceMinor)}</p>}
        </WorkflowForm>}
        {!!order.events?.length && <details><summary>Activity</summary><ul className="list-disc pl-5">{order.events.map(event => <li key={event.id}>{dateTime(event.createdAt)} · {label(event.action)} · {event.actorName}{event.note && ` · ${event.note}`}</li>)}</ul></details>}
      </article>;
    })}
  </main>;
}

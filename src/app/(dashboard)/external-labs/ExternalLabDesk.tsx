'use client';

import Link from 'next/link';
import { dateTime, label, panel, useWorkspace } from '@/app/(dashboard)/operations/ui';
import { Choice, Field, Narrative, WorkflowForm, WorkflowStatus, field, integer } from '@/app/(dashboard)/operations/WorkflowForm';

type Partner = { id: number; name: string; contact: string | null; active: boolean };
type Request = { id: number; testName: string; status: string; patient: { firstName: string; lastName: string | null } };
type Referral = { labTestRequestId: number; partnerName: string; reference: string; status: string; request: Request & { specimen: { identifier: string } | null }; note: string | null;
  sentAt: string | null; receivedAt: string | null; reportReference: string | null; resultText: string | null;
  events: { id: number; action: string; actorName: string; createdAt: string }[] };
const requestLabel = (request: Request) => `#${request.id} · ${request.testName} · ${request.patient.firstName} ${request.patient.lastName ?? ''}`;

export default function ExternalLabDesk({ requestId, manager }: { requestId?: string; manager: boolean }) {
  const { data, busy, message, error, run } = useWorkspace<{ partners: Partner[]; orders: Referral[]; eligible: Request[] }>('/api/diagnostics/external', requestId ? '?' + new URLSearchParams({ id: requestId }) : '');
  const active = data?.partners.filter(partner => partner.active) ?? [];
  function partnerForm(partner?: Partner) {
    return <WorkflowForm key={partner?.id ?? 'new'} title={partner ? 'Save partner' : 'Add partner'} busy={busy} onSubmit={form => run({ action: 'partner', id: partner?.id, name: field(form, 'name'), contact: field(form, 'contact'), active: field(form, 'active') === 'yes' }, 'Lab partner saved.')}>
      <Field name="name" title="Partner name" value={partner?.name} /><Field name="contact" title="Contact" value={partner?.contact ?? undefined} optional />
      <Choice name="active" title="Accepts referrals" value={partner?.active === false ? 'no' : 'yes'} choices={[[ 'yes', 'Yes'], ['no', 'No']]} />
    </WorkflowForm>;
  }
  return <main className="mx-auto max-w-5xl space-y-4 bg-slate-50 p-6 text-slate-900">
    <header className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">External lab orders</h1><div className="flex gap-4 text-blue-700"><Link href="/laboratory/tests">Laboratory queue</Link>{requestId && <Link href="/external-labs">External orders</Link>}</div></header>
    <WorkflowStatus message={message} error={error} loading={!data} />
    {manager && <details className={panel}><summary className="font-semibold">Lab partners</summary><div className="grid gap-3 sm:grid-cols-2">{partnerForm()}{data?.partners.map(partner => partnerForm(partner))}</div></details>}
    {!!data?.eligible.length && !!active.length && <WorkflowForm busy={busy} title="Refer lab request" onSubmit={form => run({ action: 'refer', id: integer(form, 'id'), partnerId: integer(form, 'partner'), reference: field(form, 'reference'), note: field(form, 'note') }, 'Referral recorded.')}>
      <Choice name="id" title="Lab request" choices={data.eligible.map(row => [row.id, requestLabel(row)])} />
      <Choice name="partner" title="Lab partner" choices={active.map(row => [row.id, row.name])} />
      <Field name="reference" title="Referral reference" /><Narrative name="note" title="Dispatch instructions" optional />
    </WorkflowForm>}
    {data && !active.length && <p>Add an active lab partner to refer requests.</p>}
    {data?.orders.length === 0 && <p>No external referrals found.</p>}
    {data?.orders.map(order => <article className={panel} key={order.labTestRequestId}>
      <h2 className="text-lg font-semibold"><Link className="text-blue-700 underline" href={`/external-labs?id=${order.labTestRequestId}`}>{requestLabel(order.request)}</Link> · {label(order.status)}</h2>
      <p>{order.partnerName} · Referral {order.reference}{order.sentAt && ` · Dispatched ${dateTime(order.sentAt)}`}{order.receivedAt && ` · Received ${dateTime(order.receivedAt)}`}</p>
      {order.note && <p>{order.note}</p>}
      {order.status === 'REFERRED' && <div className="flex flex-wrap gap-2">
        <WorkflowForm title="Record dispatch" busy={busy} onSubmit={form => run({ action: 'dispatch', id: order.labTestRequestId, identifier: field(form, 'specimen') || undefined }, 'Dispatch recorded.')}>
          <Field name="specimen" title="Existing specimen label" value={order.request.specimen?.identifier} optional />
        </WorkflowForm>
        <WorkflowForm title="Cancel referral" busy={busy} onSubmit={() => run({ action: 'cancel', id: order.labTestRequestId }, 'Referral cancelled. Request returned to internal processing.')} />
      </div>}
      {order.request.specimen && <p>Specimen ID {order.request.specimen.identifier}</p>}
      {['SENT', 'RECEIVED'].includes(order.status) && <WorkflowForm key={order.status} title={order.status === 'SENT' ? 'Record partner result' : 'Save report corrections'} busy={busy} onSubmit={form => run({ action: 'receive', id: order.labTestRequestId, reportReference: field(form, 'reference'), resultText: field(form, 'result') }, 'Partner result recorded.')}>
        <Field name="reference" title="Partner report reference" value={order.reportReference ?? undefined} /><Narrative name="result" title="Report transcription" value={order.resultText} />
      </WorkflowForm>}
      {order.reportReference && <><h3 className="font-medium">Partner report {order.reportReference}</h3><p className="whitespace-pre-wrap">{order.resultText}</p></>}
      {order.status === 'RECEIVED' && <WorkflowForm busy={busy} title="Release saved result" onSubmit={() => run({ action: 'release', id: order.labTestRequestId }, 'Lab result released.')} />}
      {order.status === 'RELEASED' && <Link className="text-blue-700 underline" href={`/lab/requests/${order.labTestRequestId}/report`}>View released lab report</Link>}
      <details><summary>Activity</summary><ul className="list-disc pl-5">{order.events.map(event => <li key={event.id}>{dateTime(event.createdAt)} · {label(event.action)} · {event.actorName}</li>)}</ul></details>
    </article>)}
  </main>;
}

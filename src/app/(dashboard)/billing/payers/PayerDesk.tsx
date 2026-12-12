'use client';

import { useRef } from 'react';
import Link from 'next/link';
import { formatPkr } from '@/lib/money';
import { dateTime, label, panel, useWorkspace } from '@/app/(dashboard)/operations/ui';
import { Choice, Field, Narrative, WorkflowForm, WorkflowStatus, field, integer } from '@/app/(dashboard)/operations/WorkflowForm';

type Payer = { id: number; name: string; kind: string; contact: string | null; active: boolean };
type Coverage = { id: number; payer: Payer; memberRef: string; validFrom: string; validTo: string | null; active: boolean };
type Totals = { balanceMinor: number; patientDueMinor: number; payerOutstandingMinor: number };
type Claim = { id: number; invoiceId: number; payerName: string; payerKind: string; memberRef: string; status: string; reference: string | null;
  requestedMinor: number; approvedMinor: number; invoice: { patientName: string; totals: Totals };
  events: { id: number; action: string; amountMinor: number | null; note: string | null; actorName: string; createdAt: string }[] };
type Workspace = { invoice: { id: number; patientName: string; totals: Totals } | null; service: { patientId?: number; day: string } | null;
  payers: Payer[]; coverage: Coverage[]; claims: Claim[] };

export default function PayerDesk({ manager, invoiceId, patientId }: { manager: boolean; invoiceId?: string; patientId?: string }) {
  const query = new URLSearchParams(invoiceId ? { invoiceId } : patientId ? { patientId } : {});
  const { data, busy, message, error, run } = useWorkspace<Workspace>('/api/billing/payers', '?' + query);
  const retry = useRef<{ signature: string; key: string } | null>(null);
  const patient = data?.service?.patientId ?? (patientId ? Number(patientId) : undefined);
  const activePayers = data?.payers.filter(row => row.active) ?? [];
  const applicable = data?.coverage.filter(row => row.active && row.payer.active && data.service && row.validFrom <= data.service.day && (!row.validTo || row.validTo >= data.service.day)) ?? [];
  function editPayer(payer?: Payer) {
    return <WorkflowForm key={payer?.id ?? 'new'} busy={busy} title={payer ? 'Save payer' : 'Add payer'} onSubmit={form => run({ action: 'payer', id: payer?.id, name: field(form, 'name'), kind: field(form, 'kind'), contact: field(form, 'contact'), active: field(form, 'active') === 'yes' }, 'Payer saved.')}>
      <Field name="name" title="Payer name" value={payer?.name} /><Choice name="kind" title="Payer type" value={payer?.kind} choices={[[ 'INSURANCE', 'Insurance'], ['CORPORATE', 'Corporate']]} />
      <Field name="contact" title="Contact" optional value={payer?.contact ?? undefined} /><Choice name="active" title="Active" value={payer?.active === false ? 'no' : 'yes'} choices={[[ 'yes', 'Yes'], ['no', 'No']]} />
    </WorkflowForm>;
  }
  async function remit(claim: Claim, form: FormData) {
    const payload = { action: 'remit', id: claim.id, amountMinor: integer(form, 'amount'), reference: field(form, 'reference') };
    const signature = JSON.stringify(payload);
    if (retry.current?.signature !== signature) retry.current = { signature, key: crypto.randomUUID() };
    if (await run({ ...payload, requestKey: retry.current.key }, 'Remittance posted to the invoice.')) retry.current = null;
  }
  return <main className="mx-auto max-w-5xl space-y-4 bg-slate-50 p-6 text-slate-900">
    <header className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">Insurance and corporate billing</h1><Link className="text-blue-700" href="/billing">Back to billing</Link></header>
    <div className="flex flex-wrap items-end gap-4">
      <form action="/billing/payers" className="flex items-end gap-2"><Field name="invoiceId" type="number" min={1} title="Invoice number" value={invoiceId} /><button className="rounded border p-2">Find invoice</button></form>
      <form action="/billing/payers" className="flex items-end gap-2"><Field name="patientId" type="number" min={1} title="Patient registry number" value={patient} /><button className="rounded border p-2">Find coverage</button></form>
    </div>
    <WorkflowStatus message={message} error={error} loading={!data} />
    {manager && <details className={panel}><summary className="font-semibold">Payer directory</summary><div className="grid gap-3 sm:grid-cols-2">{editPayer()}{data?.payers.map(payer => editPayer(payer))}</div></details>}
    {data && !!patient && <section className={panel}><h2 className="font-semibold">Coverage for patient #{patient}</h2>
      {data.coverage.map(row => <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
        <p>{row.payer.name} · {row.memberRef} · {row.validFrom} to {row.validTo ?? 'open end'} · {row.active && row.payer.active ? 'Active' : 'Inactive'}</p>
        {manager && <WorkflowForm title={row.active ? 'Deactivate coverage' : 'Activate coverage'} busy={busy} onSubmit={() => run({ action: 'coverage-active', id: row.id, active: !row.active }, 'Coverage updated.')} />}
      </div>)}
      {manager && !!activePayers.length && <WorkflowForm title="Add patient coverage" busy={busy} onSubmit={form => run({ action: 'coverage', patientId: patient, payerId: integer(form, 'payer'), memberRef: field(form, 'member'), validFrom: field(form, 'start'), validTo: field(form, 'end') }, 'Coverage saved.')}>
        <Choice name="payer" title="Payer" choices={activePayers.map(row => [row.id, row.name])} /><Field name="member" title="Member or employee reference" /><Field name="start" title="Coverage starts" type="date" /><Field name="end" title="Coverage ends" type="date" optional />
      </WorkflowForm>}
    </section>}
    {data?.invoice && <section className={panel}><h2 className="font-semibold">Invoice #{data.invoice.id} · {data.invoice.patientName}</h2><p>Service date {data.service?.day} · Outstanding {formatPkr(data.invoice.totals.balanceMinor)}</p>
      {!data.claims.length && (applicable.length && data.invoice.totals.balanceMinor > 0 ? <WorkflowForm title="Create claim draft" busy={busy} onSubmit={form => run({ action: 'claim', invoiceId: data.invoice!.id, coverageId: integer(form, 'coverage'), amountMinor: integer(form, 'amount'), note: field(form, 'note') }, 'Claim created.')}>
        <Choice name="coverage" title="Applicable coverage" choices={applicable.map(row => [row.id, `${row.payer.name} · ${row.memberRef}`])} />
        <Field name="amount" title="Claim amount in paisa" type="number" min={1} value={data.invoice.totals.balanceMinor} /><Narrative name="note" title="Claim notes" optional />
      </WorkflowForm> : <p>A claim requires unpaid charges and active coverage on the service date.</p>)}
    </section>}
    {data?.claims.length === 0 && <p>No claims found.</p>}
    {data?.claims.map(claim => <article className={panel} key={claim.id}>
      <h2 className="text-lg font-semibold"><Link className="text-blue-700 underline" href={`/billing/payers?invoiceId=${claim.invoiceId}`}>Invoice #{claim.invoiceId}</Link> · {claim.invoice.patientName} · {label(claim.status)}</h2>
      <p>{claim.payerName} · {label(claim.payerKind)} · Member {claim.memberRef}{claim.reference && ` · Claim ${claim.reference}`}</p>
      <p>Requested {formatPkr(claim.requestedMinor)} · Approved {formatPkr(claim.approvedMinor)} · Payer due {formatPkr(claim.invoice.totals.payerOutstandingMinor)} · Patient due {formatPkr(claim.invoice.totals.patientDueMinor)}</p>
      {claim.status === 'DRAFT' && <WorkflowForm title="Record claim submission" busy={busy} onSubmit={form => run({ action: 'submit', id: claim.id, reference: field(form, 'reference') }, 'Claim submission recorded.')}><Field name="reference" title="Payer claim reference" /></WorkflowForm>}
      {(claim.status === 'REJECTED' || (manager && claim.status === 'SUBMITTED')) && <div className="grid gap-3 sm:grid-cols-2">
        {claim.status === 'REJECTED' ? <WorkflowForm title="Reopen claim" busy={busy} onSubmit={form => run({ action: 'reopen', id: claim.id, amountMinor: integer(form, 'amount'), note: field(form, 'note') }, 'Claim reopened.')}>
          <Field name="amount" title="Requested amount in paisa" type="number" min={1} value={claim.requestedMinor} /><Narrative name="note" title="Reason for reopening" />
        </WorkflowForm> : <>
          <WorkflowForm title="Record approval" busy={busy} onSubmit={form => run({ action: 'approve', id: claim.id, amountMinor: integer(form, 'amount'), note: field(form, 'note') }, 'Payer approval recorded.')}>
            <Field name="amount" title="Approved amount in paisa" type="number" min={1} value={claim.requestedMinor} /><Narrative name="note" title="Approval notes" /></WorkflowForm>
          <WorkflowForm title="Record rejection" busy={busy} onSubmit={form => run({ action: 'reject', id: claim.id, note: field(form, 'note') }, 'Payer rejection recorded.')}><Narrative name="note" title="Rejection reason" /></WorkflowForm>
        </>}
      </div>}
      {manager && claim.status === 'APPROVED' && <div className="grid gap-3 sm:grid-cols-2">
        <WorkflowForm title="Post remittance" busy={busy} onSubmit={form => void remit(claim, form)}><Field name="amount" title="Remittance in paisa" type="number" min={1} /><Field name="reference" title="Remittance reference" /></WorkflowForm>
        <WorkflowForm title="Reduce payer allocation" busy={busy} onSubmit={form => run({ action: 'adjust', id: claim.id, amountMinor: integer(form, 'amount'), note: field(form, 'note') }, 'Payer allocation adjusted.')}>
          <Field name="amount" title="Revised total approval in paisa" type="number" min={0} /><Narrative name="note" title="Adjustment reason" /></WorkflowForm>
      </div>}
      <details><summary>Claim activity</summary><ul className="list-disc pl-5">{claim.events.map(event => <li key={event.id}>{dateTime(event.createdAt)} · {label(event.action)} · {event.actorName}{event.amountMinor !== null && ` · ${formatPkr(event.amountMinor)}`}{event.note && ` · ${event.note}`}</li>)}</ul></details>
    </article>)}
  </main>;
}

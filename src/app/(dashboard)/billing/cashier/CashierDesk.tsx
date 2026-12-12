'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Choice, Narrative, WorkflowForm, WorkflowStatus, field } from '@/app/(dashboard)/operations/WorkflowForm';
import { button, dateTime, input, panel, useWorkspace } from '@/app/(dashboard)/operations/ui';
import { formatPkr, parseMinor } from '@/lib/money';
import type { TenderTotal } from '@/lib/cashier-ledger';
import type { readCashier } from '@/lib/cashier';

type CashierData = Awaited<ReturnType<typeof readCashier>>;
type Shift = CashierData['shifts'][number];
const methodNames: Record<string, string> = { CASH: 'Cash', CARD: 'Card', TRANSFER: 'Bank transfer' };

function signedMinor(value: string) {
  const text = value.trim();
  const negative = text.startsWith('-');
  const minor = parseMinor(negative ? text.slice(1) : text);
  return minor === null ? null : negative ? -minor : minor;
}

function TenderTable({ rows, shift }: { rows: TenderTotal[]; shift?: Shift }) {
  return <div className="overflow-x-auto">
    <table className="w-full whitespace-nowrap text-left text-sm">
      <thead><tr className="border-b"><th scope="col" className="p-2">Method</th><th scope="col" className="p-2">Payments</th>
        <th scope="col" className="p-2">Refunds</th><th scope="col" className="p-2">Net posted</th>
        {shift && <th scope="col" className="p-2">Expected at close</th>}
        {shift?.closedAt && <><th scope="col" className="p-2">Actual at close</th><th scope="col" className="p-2">Discrepancy</th></>}
      </tr></thead>
      <tbody>{rows.map(row => {
        const line = shift?.lines.find(item => item.method === row.method);
        return <tr key={row.method} className="border-b">
          <th scope="row" className="p-2 font-medium">{methodNames[row.method] ?? row.method}</th>
          <td className="p-2">{formatPkr(row.paidMinor)} <span className="text-slate-600">({row.paymentCount})</span></td>
          <td className="p-2">{formatPkr(row.refundedMinor)} <span className="text-slate-600">({row.refundCount})</span></td>
          <td className="p-2">{formatPkr(row.paidMinor - row.refundedMinor)}</td>
          {line && <td className="p-2">{formatPkr(line.expectedMinor)}</td>}
          {line?.observedMinor != null && line.differenceMinor != null && <>
            <td className="p-2">{formatPkr(line.observedMinor)}</td>
            <td className={'p-2' + (line.differenceMinor ? ' font-semibold text-red-700' : '')}>{formatPkr(line.differenceMinor)}</td>
          </>}
        </tr>;
      })}</tbody>
    </table>
  </div>;
}

export default function CashierDesk({ initialData }: { initialData: CashierData }) {
  const path = '/api/billing/cashier';
  const { data, busy, error, message, run, reload } = useWorkspace(path, '?' + new URLSearchParams({ date: initialData.date }), initialData);
  const [inputError, setInputError] = useState('');
  const view = data ?? initialData;

  function open(form: FormData) {
    const openingCashMinor = parseMinor(field(form, 'opening'));
    if (openingCashMinor === null) return setInputError('Enter the opening cash amount in PKR.');
    setInputError('');
    void run({ action: 'open', openingCashMinor, requestKey: crypto.randomUUID() }, 'Cashier shift opened.');
  }

  function close(event: FormEvent<HTMLFormElement>, shift: Shift) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const CASH = parseMinor(field(form, 'CASH'));
    const CARD = signedMinor(field(form, 'CARD'));
    const TRANSFER = signedMinor(field(form, 'TRANSFER'));
    if (CASH === null || CARD === null || TRANSFER === null) return setInputError('Enter an actual amount for each method. Use zero when there was no activity.');
    setInputError('');
    void run({ action: 'close', shiftId: shift.id, snapshot: shift.snapshot, observed: { CASH, CARD, TRANSFER },
      note: field(form, 'note'), requestKey: crypto.randomUUID() }, 'Cashier shift closed.');
  }

  return <main className="mx-auto max-w-6xl space-y-4 bg-slate-50 p-6 text-slate-900">
    <header className="space-y-2">
      <Link className="text-blue-700 underline" href="/billing">Billing</Link>
      <h1 className="text-2xl font-bold">Cashier reconciliation</h1>
      <form action="/billing/cashier" className="flex flex-wrap items-end gap-2">
        <label className="text-sm">Business date (Pakistan time)<input className={input} type="date" name="date" defaultValue={view.date} required /></label>
        <button className={button}>View day</button>
        <button className="rounded border px-3 py-2 text-sm" type="button" onClick={() => { setInputError(''); reload(); }}>Refresh totals</button>
      </form>
    </header>
    <WorkflowStatus error={inputError || error} message={message} />
    {view.active && view.active.businessDate !== view.today && <p>
      Close your <Link className="text-blue-700 underline" href={'/billing/cashier?date=' + view.active.businessDate}>shift from {view.active.businessDate}</Link> before opening today’s shift.
    </p>}
    {!view.active && view.date === view.today && <section className={panel}>
      <h2 className="font-semibold">Start a shift</h2>
      <WorkflowForm busy={busy} title="Open cashier shift" onSubmit={open}>
        <label className="block text-sm">Opening cash (PKR)<input className={input} name="opening" inputMode="decimal" defaultValue="0.00" required /></label>
      </WorkflowForm>
    </section>}
    <section className={panel}>
      <h2 className="font-semibold">Cashier shifts</h2>
      {view.shifts.length === 0 && <p>No shifts for this date.</p>}
      {view.shifts.map(shift => <article key={shift.id} className="space-y-3 rounded border p-3">
        <h3 className="font-semibold">Shift #{shift.id} · {shift.cashierName}</h3>
        <p className="text-sm">Opened {dateTime(shift.openedAt)} · Opening cash {formatPkr(shift.openingCashMinor)}
          {shift.closedAt && ` · Closed ${dateTime(shift.closedAt)}`}</p>
        <TenderTable rows={shift.lines} shift={shift} />
        {shift.closedAt && <p className="font-medium">
          {shift.discrepancy ? shift.reviews[0]?.decision === 'EXPLAINED' ? 'Discrepancy explained'
            : shift.reviews.length ? 'Discrepancy unresolved' : 'Discrepancy awaiting review' : 'Balanced'}
        </p>}
        {shift.note && <p className="whitespace-pre-wrap text-sm">Closeout note · {shift.note}</p>}
        {shift.canClose && <form className="space-y-2 rounded border p-3" onSubmit={event => close(event, shift)}>
          <p className="text-sm">Count the cash drawer, including opening cash. Use the net amounts from the card terminal and bank records. Negative electronic totals are allowed for net refunds.</p>
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="text-sm">Cash counted (PKR)<input className={input} name="CASH" inputMode="decimal" required /></label>
            <label className="text-sm">Card net confirmed (PKR)<input className={input} name="CARD" inputMode="decimal" required /></label>
            <label className="text-sm">Bank transfer net confirmed (PKR)<input className={input} name="TRANSFER" inputMode="decimal" required /></label>
          </div>
          <Narrative name="note" title="Closeout note, required for discrepancies" optional />
          <button className={button} disabled={busy}>Close cashier shift</button>
        </form>}
        {shift.reviews.length > 0 && <section className="space-y-2">
          <h4 className="font-semibold">Discrepancy reviews</h4>
          <ul className="space-y-2">{shift.reviews.map(review => <li key={review.id} className="border-l-2 pl-2 text-sm">
            <p>{review.decision === 'EXPLAINED' ? 'Explained' : 'Unresolved'} · {review.reviewerName} · {dateTime(review.createdAt)}</p>
            <p className="whitespace-pre-wrap">{review.note}</p>
          </li>)}</ul>
        </section>}
        {shift.canReview && <WorkflowForm busy={busy} title="Save discrepancy review" onSubmit={form => {
          setInputError('');
          void run({ action: 'review', shiftId: shift.id, decision: field(form, 'decision'), note: field(form, 'note'),
            requestKey: crypto.randomUUID() }, 'Discrepancy review recorded.');
        }}>
          <Choice name="decision" title="Review outcome" choices={[[ 'UNRESOLVED', 'Unresolved'], ['EXPLAINED', 'Explained']]} />
          <Narrative name="note" title="Review note" />
        </WorkflowForm>}
      </article>)}
    </section>
    {view.daily && <section className={panel}>
      <h2 className="font-semibold">Facility totals for {view.date}</h2>
      <TenderTable rows={view.daily.all} />
      <details><summary className="cursor-pointer font-medium">Counter activity outside a shift</summary>
        <TenderTable rows={view.daily.unassigned} />
      </details>
      <details><summary className="cursor-pointer font-medium">Payer remittances</summary>
        <TenderTable rows={view.daily.payers} />
      </details>
    </section>}
  </main>;
}

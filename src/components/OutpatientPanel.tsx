'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { formatPkr, parseMinor } from '@/lib/money';
import { invoiceTotals, paymentRemaining } from '@/lib/billing-balances';

type Payment = { id: number; payerClaimId?: number | null; amountMinor: number; method: string; refunds: { id: number; amountMinor: number }[] };
type Collection = { method: string; amountMinor: number; count: number; refundedMinor: number };
type Invoice = { id: number; payerClaim?: { status: string; approvedMinor: number; payments: { amountMinor: number }[] } | null; totalMinor: number; payments: Payment[]; lines: { id: number; description: string; amountMinor: number; credits: { amountMinor: number }[] }[] };
type Charge = { sourceKey: string; description: string; amountMinor: number | null };
type Billing = { patientName: string; available: Charge[]; invoices: Invoice[] };
type Movement = { id: number; kind: string; quantityDelta: number; returnOfId: number | null; balanceAfter: number;
  batchAllocations: { batchId: number; quantityDelta: number; bucket: string; batch: { lot: string; expiresOn: string } }[] };
type Medicine = { id: number; medicineName: string; strength: string; stock: number; unitPriceMinor: number | null };
type Pharmacy = { firstName: string; lastName: string; prescription: { medicines: { id: number; quantity: number; dosage: string; frequency: string; duration: string; instructions: string | null; medicine: Medicine & { available: number }; movements: Movement[] }[] } | null };

const input = 'rounded border bg-white px-2 py-1 text-gray-900';
const button = 'rounded bg-blue-700 px-3 py-1.5 text-white disabled:opacity-50';

async function json<T>(path: string, data?: object, method = 'POST'): Promise<T> {
  const response = await fetch(path, data ? { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : {});
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || 'Unable to complete the request.');
  return body;
}

export default function OutpatientPanel({ mode, initialId, canPrice, inpatient = false, canAdjust = false }: { mode: 'billing' | 'pharmacy'; initialId?: number; canPrice?: boolean; inpatient?: boolean; canAdjust?: boolean }) {
  const path = `/api/${mode}`;
  const encounterKey = inpatient ? 'stayId' : 'appointmentId';
  const [visit, setVisit] = useState<Billing | Pharmacy | null>(null);
  const [id, setId] = useState(initialId ?? 0);
  const [medicines, setMedicines] = useState<Medicine[] | null>(null);
  const [ledger, setLedger] = useState<{ name: string; rows: Movement[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<{ id: number; kind: 'payment' | 'refund' } | null>(null);
  const [collections, setCollections] = useState<Collection[] | null>(null);
  const retryKeys = useRef(new Map<string, string>());

  useEffect(() => {
    if (mode !== 'billing') return;
    let active = true;
    json<Collection[]>('/api/billing?collections=1').then(data => { if (active) setCollections(data); })
      .catch(error => { if (active) setError(error.message); });
    return () => { active = false; };
  }, [mode, receipt]);

  async function run(work: () => Promise<void>) {
    setBusy(true); setError(''); setMessage('');
    try { await work(); } catch (error) { setError(error instanceof Error ? error.message : 'Unable to complete the request.'); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    if (!initialId) return;
    let active = true;
    json<Billing | Pharmacy>(`${path}?${encounterKey}=${initialId}`).then(data => { if (active) setVisit(data); })
      .catch(error => { if (active) setError(error.message); });
    return () => { active = false; };
  }, [initialId, path, encounterKey]);

  async function load(appointmentId: number) {
    setVisit(null); setReceipt(null);
    const data = await json<Billing | Pharmacy>(`${path}?${encounterKey}=${appointmentId}`);
    setVisit(data); setId(appointmentId);
  }

  function submit(event: FormEvent<HTMLFormElement>, data: (form: FormData) => object, success: string, key?: string) {
    event.preventDefault();
    const form = event.currentTarget;
    const payload = new FormData(form);
    void run(async () => {
      const change = data(payload);
      const signature = JSON.stringify(change);
      if ('action' in change && ['payment', 'refund', 'inpatient-charge', 'dispense', 'return'].includes(String(change.action))) {
        const requestKey = retryKeys.current.get(signature) ?? crypto.randomUUID();
        retryKeys.current.set(signature, requestKey);
        Object.assign(change, { requestKey });
      }
      const result = await json<{ id: number }>(path, change);
      const updated = await json<Billing | Pharmacy>(`${path}?${encounterKey}=${id}`);
      setVisit(updated);
      retryKeys.current.delete(signature);
      setMessage(success);
      if (key === 'payment' || key === 'refund') setReceipt({ id: result.id, kind: key });
      form.reset();
    });
  }

  const bill = visit && 'invoices' in visit ? visit : null;
  const pharmacy = visit && 'prescription' in visit ? visit : null;
  return <main className="mx-auto max-w-5xl space-y-4 p-6 text-gray-900">
    <h1 className="text-2xl font-bold">{mode === 'billing' ? inpatient ? 'Inpatient billing' : 'Outpatient billing' : 'Pharmacy'}</h1>
    {mode === 'billing' && <nav className="flex flex-wrap gap-4 text-blue-700"><Link href="/billing">Outpatient billing</Link><Link href="/billing?kind=inpatient">Inpatient billing</Link><Link href="/billing/payers">Insurance and corporate billing</Link><Link href="/billing/cashier">Cashier reconciliation</Link></nav>}
    <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
      event.preventDefault(); const term = Number(new FormData(event.currentTarget).get('id')); void run(() => load(term));
    }}><label>{inpatient ? 'Inpatient episode number' : 'Appointment number'}<input className={`${input} block`} name="id" type="number" min="1" required defaultValue={initialId} /></label><button className={button} disabled={busy}>Open {inpatient ? 'episode' : 'visit'}</button></form>
    {error && <p role="alert" className="rounded bg-red-50 p-2 text-red-800">{error}</p>}
    {message && <p role="status">{message}</p>}
    {collections && <section className="rounded border bg-white p-3"><h2 className="font-semibold">Today’s net collections · {formatPkr(collections.reduce((total, entry) => total + entry.amountMinor, 0))}</h2>
      {collections.map(entry => <span key={entry.method} className="mr-4 text-sm">{entry.method} · {formatPkr(entry.amountMinor)} · {entry.count} payments{entry.refundedMinor > 0 && ` · ${formatPkr(entry.refundedMinor)} refunded`}</span>)}</section>}
    {receipt && <Link className="font-semibold text-blue-700 underline" href={`/billing/${receipt.kind === 'refund' ? 'refunds' : 'receipts'}/${receipt.id}`}>Open {receipt.kind === 'refund' ? 'refund ' : ''}receipt #{receipt.id}</Link>}
    {bill && <>
      <h2 className="text-xl font-semibold">{bill.patientName} · {inpatient ? 'Episode' : 'Visit'} #{id}</h2>
      {inpatient && canAdjust && <form className="flex flex-wrap items-end gap-2 rounded border bg-white p-4" onSubmit={event => submit(event, form => ({ action: 'inpatient-charge', stayId: id, description: form.get('description'), amountMinor: parseMinor(form.get('amount')) }), 'Inpatient charge added.')}>
        <label>Approved ward or service charge<input className={`${input} block`} name="description" required maxLength={160} /></label><label>Amount (PKR)<input className={`${input} block w-32`} name="amount" required type="number" min="0.01" step="0.01" /></label><button className={button} disabled={busy}>Add charge</button>
      </form>}
      <form key={`charges-${bill.invoices.length}-${id}`} className="space-y-2 rounded border bg-white p-4" onSubmit={event => submit(event, form => ({ action: inpatient ? 'inpatient-invoice' : 'invoice', [encounterKey]: id, sources: form.getAll('sources') }), 'Invoice issued.')}>
        <h3 className="font-semibold">Unbilled charges</h3>
        {bill.available.map(line => <label className="flex gap-2" key={line.sourceKey}><input type="checkbox" name="sources" value={line.sourceKey} disabled={line.amountMinor === null} defaultChecked={line.amountMinor !== null} />{line.description} · {line.amountMinor === null ? 'Price unavailable' : formatPkr(line.amountMinor)}</label>)}
        {!bill.available.length && <p>No unbilled charges.</p>}
        <button className={button} disabled={busy || !bill.available.some(line => line.amountMinor !== null)}>Issue invoice</button>
      </form>
      {bill.invoices.map(invoice => {
        const totals = invoiceTotals(invoice);
        return <section key={invoice.id} className="space-y-2 rounded border bg-white p-4">
          <h3 className="font-semibold">Invoice #{invoice.id} · {formatPkr(invoice.totalMinor)}</h3>
          <p>Credits {formatPkr(totals.creditMinor)} · Net paid {formatPkr(totals.paidMinor)} · Balance {formatPkr(totals.balanceMinor)}{totals.refundableMinor > 0 && ` · Refundable credit ${formatPkr(totals.refundableMinor)}`}</p>
          <p>Patient due {formatPkr(totals.patientDueMinor)} · Payer due {formatPkr(totals.payerOutstandingMinor)}</p>
          <Link className="text-blue-700 underline" href={`/billing/payers?invoiceId=${invoice.id}`}>Coverage and payer claim</Link>
          <ul className="list-disc pl-5">{invoice.lines.map(line => <li key={line.id}>{line.description} · {formatPkr(line.amountMinor)}{line.credits.length > 0 && ` · Credit ${formatPkr(line.credits.reduce((sum, credit) => sum + credit.amountMinor, 0))}`}</li>)}</ul>
          {invoice.payments.map(payment => <div className="space-y-2 border-t pt-2" key={payment.id}>
            <Link className="mr-3 text-blue-700 underline" href={`/billing/receipts/${payment.id}`}>Receipt #{payment.id} · {formatPkr(payment.amountMinor)}</Link>
            {payment.refunds.map(refund => <Link key={refund.id} className="mr-3 text-blue-700 underline" href={`/billing/refunds/${refund.id}`}>Refund #{refund.id} · {formatPkr(refund.amountMinor)}</Link>)}
            {canAdjust && !payment.payerClaimId && paymentRemaining(payment) > 0 && <details><summary className="cursor-pointer font-medium text-blue-700">Record refund for this payment</summary>
              <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={event => submit(event, form => ({ action: 'refund', paymentId: payment.id, kind: form.get('kind'), amountMinor: parseMinor(form.get('amount')), reason: form.get('reason'), reference: form.get('reference') }), 'Refund recorded.', 'refund')}>
                <label>Type<select className={`${input} block`} name="kind"><option value="CREDIT">Invoice credit</option><option value="CORRECTION">Payment correction</option></select></label>
                <label>Amount (PKR)<input className={`${input} block w-28`} name="amount" required type="number" min="0.01" max={paymentRemaining(payment) / 100} step="0.01" /></label>
                <label>Reason<input className={`${input} block`} name="reason" required maxLength={1000} /></label><label>Transaction reference<input className={`${input} block`} name="reference" required={payment.method !== 'CASH'} maxLength={120} /></label><button className={button} disabled={busy}>Record refund</button>
              </form>
            </details>}
          </div>)}
          {totals.patientDueMinor > 0 && <form className="flex flex-wrap items-end gap-2" onSubmit={event => submit(event, form => ({
            action: 'payment', invoiceId: invoice.id, amountMinor: parseMinor(form.get('amount')), method: form.get('method'), reference: form.get('reference'),
          }), 'Payment recorded.', 'payment')}>
            <label>Amount (PKR)<input className={`${input} block w-32`} required type="number" name="amount" min="0.01" max={totals.patientDueMinor / 100} step="0.01" /></label>
            <label>Method<select className={`${input} block`} name="method"><option>CASH</option><option>CARD</option><option>TRANSFER</option></select></label>
            <label>Reference<input className={`${input} block`} name="reference" maxLength={120} /></label><button className={button} disabled={busy}>Record payment</button>
          </form>}
        </section>;
      })}
    </>}
    {pharmacy && <>
      <h2 className="text-xl font-semibold">{pharmacy.firstName} {pharmacy.lastName} · Visit #{id}</h2>
      {!pharmacy.prescription?.medicines.length && <p>No medicines prescribed.</p>}
      {pharmacy.prescription?.medicines.map(item => {
        const remaining = item.quantity + item.movements.reduce((total, movement) => total + movement.quantityDelta, 0);
        return <section key={item.id} className="space-y-2 rounded border bg-white p-4"><h3 className="font-semibold">{item.medicine.medicineName} · {item.medicine.strength}</h3>
          <p>{item.dosage} · {item.frequency} · {item.duration}{item.instructions && ` · ${item.instructions}`}</p>
          <p>{remaining} remaining · {item.medicine.available} verified units available · {item.medicine.unitPriceMinor === null ? 'Unit price unavailable' : `${formatPkr(item.medicine.unitPriceMinor)} per unit`}</p>
          <Link className="text-blue-700 underline" href={`/pharmacy/batches?medicineId=${item.medicine.id}`}>View medicine batches</Link>
          {remaining > 0 && item.medicine.available > 0 && item.medicine.unitPriceMinor !== null && <form className="flex items-end gap-2" onSubmit={event => submit(event, form => ({ action: 'dispense', lineId: item.id, quantity: Number(form.get('quantity')) }), 'Medicine dispensed.')}>
            <label>Quantity<input required className={`${input} block w-24`} type="number" step="1" min="1" max={Math.min(remaining, item.medicine.available)} name="quantity" /></label><button className={button} disabled={busy}>Dispense</button>
          </form>}
          {item.movements.filter(movement => movement.kind === 'DISPENSE').map(movement => {
            const available = -movement.quantityDelta - item.movements.filter(row => row.returnOfId === movement.id).reduce((total, row) => total + row.quantityDelta, 0);
            return <div key={movement.id}><p>Dispense #{movement.id}{movement.batchAllocations.map(row => ` · Lot ${row.batch.lot} · ${-row.quantityDelta} units · Expiry ${row.batch.expiresOn}`)}</p>{available > 0 && <form className="flex flex-wrap items-end gap-2" onSubmit={event => submit(event, form => ({ action: 'return', movementId: movement.id, batchId: Number(form.get('batchId')) || undefined, quantity: Number(form.get('quantity')), reason: form.get('reason') }), 'Stock returned. Invoiced returns appear as credits in Billing.')}>
              <label>Return from dispense #{movement.id}<input required className={`${input} block w-24`} type="number" step="1" min="1" max={available} name="quantity" /></label>
              {!!movement.batchAllocations.length && <label>Returned lot<select className={`${input} block`} name="batchId">{movement.batchAllocations.map(row => <option key={row.batchId} value={row.batchId}>{row.batch.lot}</option>)}</select></label>}
              <label>Return reason<input required className={`${input} block`} name="reason" maxLength={1000} /></label><button className={button} disabled={busy}>Return stock</button>
            </form>}</div>;
          })}
        </section>;
      })}
    </>}
    {mode === 'pharmacy' && <section className="space-y-3 rounded border bg-white p-4">
      <h2 className="font-semibold">Medicine stock</h2>
      <Link className="text-blue-700 underline" href="/pharmacy/batches">Batches and expiry</Link>
      <form className="flex gap-2" onSubmit={event => { event.preventDefault(); const q = String(new FormData(event.currentTarget).get('q')); void run(async () => setMedicines(await json<Medicine[]>(`${path}?q=${encodeURIComponent(q)}`))); }}>
        <input className={input} name="q" aria-label="Medicine name" placeholder="Medicine name" /><button className={button} disabled={busy}>Search stock</button>
      </form>
      {medicines?.map(item => <div className="flex flex-wrap items-center gap-3 border-t py-2" key={item.id}><span>{item.medicineName} · {item.strength} · {item.stock} in stock · {item.unitPriceMinor === null ? 'Unpriced' : formatPkr(item.unitPriceMinor)}</span>
        <button className="text-blue-700 underline" disabled={busy} onClick={() => void run(async () => setLedger({ name: item.medicineName, rows: await json<Movement[]>(`${path}?medicineId=${item.id}`) }))}>Stock history</button>
        {canPrice && <form className="flex gap-2" onSubmit={event => { event.preventDefault(); const unitPriceMinor = parseMinor(new FormData(event.currentTarget).get('price')); void run(async () => {
          await json(path, { medicineId: item.id, unitPriceMinor }, 'PUT'); setMedicines(rows => rows?.map(row => row.id === item.id ? { ...row, unitPriceMinor } : row) ?? null); if (id) await load(id); setMessage('Unit price saved.');
        }); }}><label>Unit price (PKR) <input required className={`${input} w-24`} name="price" type="number" min="0" step="0.01" defaultValue={item.unitPriceMinor === null ? '' : item.unitPriceMinor / 100} /></label><button className={button} disabled={busy}>Save price</button></form>}
      </div>)}
      {ledger && <div className="border-t pt-2"><h3 className="font-semibold">{ledger.name} stock history</h3>{ledger.rows.map(row => <p key={row.id}>#{row.id} · {row.kind} · {row.quantityDelta} units · {row.balanceAfter} remaining{row.batchAllocations.map(item => ` · ${item.batch.lot} ${item.quantityDelta} ${item.bucket}`)}</p>)}</div>}
    </section>}
  </main>;
}

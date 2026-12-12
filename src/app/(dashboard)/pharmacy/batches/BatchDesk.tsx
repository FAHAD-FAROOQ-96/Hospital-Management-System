'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Field, Narrative, WorkflowForm, WorkflowStatus, field, integer } from '@/app/(dashboard)/operations/WorkflowForm';
import { button, panel, useWorkspace } from '@/app/(dashboard)/operations/ui';

type Batch = { id: number; lot: string; expiresOn: string; onHand: number; quarantined: number };
type Row = { id: number; medicineName: string; strength: string; stock: number; deletedAt: string | null;
  available: number; expired: number; quarantined: number; unverified: number; batches: Batch[] };

export default function BatchDesk({ medicineId, term }: { medicineId?: string; term?: string }) {
  const query = new URLSearchParams(medicineId ? { medicineId } : { q: term ?? '' });
  const { data, busy, error, message, run } = useWorkspace<{ today: string; medicines: Row[] }>('/api/pharmacy/batches', '?' + query);
  const [retry, setRetry] = useState<{ signature: string; requestKey: string } | null>(null);
  async function post(data: object, notice: string) {
    const signature = JSON.stringify(data);
    const requestKey = retry?.signature === signature ? retry.requestKey : crypto.randomUUID();
    setRetry({ signature, requestKey });
    if (await run({ ...data, requestKey }, notice)) setRetry(null);
  }
  return <main className="mx-auto max-w-5xl space-y-4 bg-slate-50 p-6 text-slate-900">
    <h1 className="text-2xl font-bold">Pharmacy batches and expiry</h1>
    <Link className="text-blue-700 underline" href="/pharmacy">Back to dispensing</Link>
    <form action="/pharmacy/batches" className="flex items-end gap-2"><Field name="q" title="Medicine name" value={term} optional /><button className={button}>Find medicine</button></form>
    <WorkflowStatus loading={!data} error={error} message={message} />
    {data?.medicines.length === 0 && <p>No medicines found.</p>}
    {data?.medicines.map(row => <section key={row.id} className={panel}>
      <h2 className="font-semibold"><Link className="text-blue-700 underline" href={`/pharmacy/batches?medicineId=${row.id}`}>{row.medicineName} · {row.strength}</Link></h2>
      <p>{row.stock} physical · {row.available} available · {row.expired} expired · {row.quarantined} quarantined · {row.unverified} unverified</p>
      {row.batches.map(batch => <div className="border-t py-2" key={batch.id}>
        <p>Lot {batch.lot} · Expires {batch.expiresOn}{batch.expiresOn < data.today && ' · Expired'} · {batch.onHand} on hand · {batch.quarantined} in quarantine</p>
        {(['ON_HAND', 'QUARANTINE'] as const).filter(bucket => (bucket === 'ON_HAND' ? batch.onHand : batch.quarantined) > 0).map(bucket =>
          <details key={bucket}><summary className="text-blue-700">{bucket === 'ON_HAND' ? 'Dispose of on-hand stock' : 'Dispose of quarantined stock'}</summary>
            <WorkflowForm busy={busy} title="Record disposal" onSubmit={form => post({ action: 'dispose', batchId: batch.id, bucket, quantity: integer(form, 'quantity'), reason: field(form, 'reason') }, 'Disposal recorded.')}>
              <Field name="quantity" type="number" min={1} title="Quantity to dispose" /><Narrative name="reason" title="Disposal reason" />
            </WorkflowForm>
          </details>)}
      </div>)}
      {!row.deletedAt && (['receive','verify'] as const).filter(action => action === 'receive' || row.unverified > 0).map(action =>
        <details key={action}><summary className="text-blue-700">{action === 'receive' ? 'Receive a new batch' : 'Verify stock already on hand'}</summary>
          <WorkflowForm busy={busy} title={action === 'receive' ? 'Receive batch' : 'Verify batch'} onSubmit={form =>
            post({ action, medicineId: row.id, lot: field(form, 'lot'), expiresOn: field(form, 'expiry'), quantity: integer(form, 'quantity') }, 'Batch recorded.')}>
            <Field name="lot" title="Lot number" /><Field name="expiry" title="Expiry date" type="date" /><Field name="quantity" title="Quantity" min={1} type="number" />
          </WorkflowForm>
        </details>)}
    </section>)}
  </main>;
}

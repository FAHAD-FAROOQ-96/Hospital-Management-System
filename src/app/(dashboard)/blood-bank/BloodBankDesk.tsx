'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Field, WorkflowStatus } from '@/app/(dashboard)/operations/WorkflowForm';
import { button, useWorkspace } from '@/app/(dashboard)/operations/ui';
import Inventory, { type StockView } from './Inventory';
import Requests, { type RequestView } from './Requests';

type Filters = { id?: string; appointmentId?: string; stayId?: string; unitId?: string; view?: string; history?: string; q?: string };

export default function BloodBankDesk({ filters, role, canReadStock }: { filters: Filters; role: string; canReadStock: boolean }) {
  const query = new URLSearchParams(Object.entries(filters).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
  const workspace = useWorkspace<StockView | RequestView>('/api/blood-bank', '?' + query);
  const { data, error, message, busy } = workspace;
  const [version, refreshForms] = useState(0);
  const [retry, setRetry] = useState<{ signature: string; key: string } | null>(null);
  async function run(payload: object, notice: string) {
    const signature = JSON.stringify(payload);
    const requestKey = retry?.signature === signature ? retry.key : crypto.randomUUID();
    setRetry({ signature, key: requestKey });
    const saved = await workspace.run({ ...payload, requestKey }, notice);
    if (saved) { setRetry(null); refreshForms(value => value + 1); }
    return saved;
  }
  const stock = filters.view === 'stock' || !!filters.unitId;
  return <main className="mx-auto max-w-5xl space-y-4 bg-slate-50 p-6 text-slate-900">
    <header><h1 className="text-2xl font-bold">Blood bank</h1>
      <nav className="flex flex-wrap gap-4 text-blue-700 underline">
        <Link href="/blood-bank">Open requests</Link><Link href="/blood-bank?history=1">Closed requests</Link>
        {canReadStock && <Link href="/blood-bank?view=stock">Donors and inventory</Link>}
      </nav>
    </header>
    {stock ? <form action="/blood-bank" className="flex items-end gap-2"><input type="hidden" name="view" value="stock" />
      <Field name="q" title="Donor, unit, or donation reference" value={filters.q} optional /><button className={button}>Search inventory</button></form> :
      <form action="/blood-bank" className="flex items-end gap-2"><Field name="id" title="Transfusion request number" type="number" min={1} value={filters.id} />
        <button className={button}>Find request</button></form>}
    <WorkflowStatus loading={!data} message={message} error={error} />
    {data && 'units' in data && <Inventory key={version} data={data} lab={role === 'LAB_TECHNICIAN'} busy={busy} run={run} unitId={filters.unitId} />}
    {data && 'requests' in data && <Requests key={version} data={data} busy={busy} run={run} role={role} filters={filters} />}
  </main>;
}

'use client';

import { useRef, useState, type FormEvent } from 'react';
import { formatPkr, parseMinor } from '@/lib/money';
import { button, dateTime, input, label, panel, useWorkspace } from './ui';

type Supplier = { id: number; name: string; contactName: string | null; email: string | null; phone: string | null; active: boolean };
type Medicine = { id: number; medicineName: string; strength: string };
type Order = { id: number; status: string; createdAt: string; supplier: Supplier; lines: { id: number; quantity: number; unitCostMinor: number; medicine: Medicine; receipts: { quantity: number }[] }[];
  receipts: { id: number; reference: string; createdAt: string; lines: { quantity: number }[] }[] };
type ProcurementData = { suppliers: Supplier[]; medicines: Medicine[]; orders: Order[] };

export default function Procurement() {
  const [history, setHistory] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [lineKeys, setLineKeys] = useState([1]);
  const nextLine = useRef(2);
  const receipts = useRef(new Map<string, string>());
  const { data, error, message, busy, run } = useWorkspace<ProcurementData>('/api/operations/procurement', history ? '?history=1' : '');

  function supplier(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const values = new FormData(form);
    void run({ action: 'supplier', ...Object.fromEntries(values), id: editing?.id, active: values.has('active') }, 'Supplier saved.').then(ok => { if (ok) { setEditing(null); form.reset(); } });
  }

  return <>
    {error && <p role="alert" className="rounded bg-red-50 p-3 text-red-800">{error}</p>}{message && <p role="status">{message}</p>}
    <section className={panel}><h2 className="font-semibold">Suppliers</h2><div className="flex flex-wrap gap-3">{data?.suppliers.map(item => <button key={item.id} type="button" onClick={() => setEditing(item)} className="text-blue-700 underline">{item.name}{item.active ? '' : ' · inactive'}</button>)}</div>
      <form key={editing?.id ?? 'new'} onSubmit={supplier} className="space-y-3"><h3 className="font-medium">{editing ? 'Edit supplier' : 'Add supplier'}</h3><div className="grid gap-3 sm:grid-cols-2">
        {([['name', 'Supplier name'], ['contactName', 'Contact name'], ['email', 'Email'], ['phone', 'Phone']] as const).map(([key, title]) => <label key={key}>{title}<input name={key} type={key === 'email' ? 'email' : 'text'} required={key === 'name'} className={input} defaultValue={editing?.[key] ?? ''} /></label>)}
      </div><label className="block"><input name="active" type="checkbox" defaultChecked={editing?.active ?? true} /> Active supplier</label><div className="flex gap-3"><button className={button} disabled={busy}>Save supplier</button>{editing && <button type="button" onClick={() => setEditing(null)}>New supplier</button>}</div></form>
    </section>
    <form className={panel} onSubmit={event => { event.preventDefault(); const form = event.currentTarget; const values = new FormData(form);
      const lines = lineKeys.map(key => ({ medicineId: Number(values.get(`medicine-${key}`)), quantity: Number(values.get(`quantity-${key}`)), unitCostMinor: parseMinor(values.get(`cost-${key}`)) }));
      void run({ action: 'order', supplierId: Number(values.get('supplier')), lines }, 'Purchase order placed.').then(ok => { if (ok) { form.reset(); setLineKeys([1]); setHistory(false); } });
    }}><h2 className="font-semibold">Place purchase order</h2><label>Supplier<select name="supplier" className={input} required defaultValue=""><option value="">Choose supplier</option>{data?.suppliers.filter(item => item.active).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      {lineKeys.map(key => <div className="grid items-end gap-2 sm:grid-cols-4" key={key}><label>Medicine<select name={`medicine-${key}`} required className={input} defaultValue=""><option value="">Choose medicine</option>{data?.medicines.map(item => <option key={item.id} value={item.id}>{item.medicineName} · {item.strength}</option>)}</select></label><label>Quantity<input name={`quantity-${key}`} type="number" min="1" max="100000" required className={input} /></label><label>Unit cost (PKR)<input name={`cost-${key}`} type="number" min="0" step="0.01" required className={input} /></label>{lineKeys.length > 1 && <button type="button" className="text-blue-700" onClick={() => setLineKeys(items => items.filter(item => item !== key))}>Remove line</button>}</div>)}
      <div className="flex gap-3"><button type="button" disabled={lineKeys.length >= 50} onClick={() => { const key = nextLine.current++; setLineKeys(items => [...items, key]); }}>Add line</button><button className={button} disabled={busy}>Place order</button></div>
    </form>
    <div className="flex justify-between"><h2 className="font-semibold">{history ? 'Closed purchase orders' : 'Open purchase orders'}</h2><button type="button" onClick={() => setHistory(!history)} className="text-blue-700 underline">{history ? 'Show open orders' : 'Show order history'}</button></div>
    {data?.orders.map(order => {
      const open = ['ORDERED', 'PARTIAL'].includes(order.status);
      const lines = order.lines.map(line => ({ ...line, remaining: line.quantity - line.receipts.reduce((sum, receipt) => sum + receipt.quantity, 0) }));
      return <section key={order.id} className={panel}><h3 className="font-semibold">PO #{order.id} · {order.supplier.name} · {label(order.status)}</h3><p>{dateTime(order.createdAt)}</p>
        <form className="space-y-2" onSubmit={event => { event.preventDefault(); const form = event.currentTarget; const values = new FormData(form);
          const received = lines.map(line => {
            const lot = String(values.get(`lot-${line.id}`) ?? '').trim();
            const expiresOn = String(values.get(`expiry-${line.id}`) ?? '');
            return { lineId: line.id, quantity: Number(values.get(String(line.id))), batch: lot || expiresOn ? { lot, expiresOn } : undefined };
          }).filter(line => line.quantity > 0);
          const payload = { action: 'receive', orderId: order.id, reference: values.get('reference'), lines: received };
          const signature = JSON.stringify(payload); const requestKey = receipts.current.get(signature) ?? crypto.randomUUID(); receipts.current.set(signature, requestKey);
          void run({ ...payload, requestKey }, 'Receipt posted to medicine stock.').then(ok => { if (ok) { receipts.current.delete(signature); form.reset(); } });
        }}>{lines.map(line => <div className="space-y-2" key={line.id}><p>{line.medicine.medicineName} · {line.quantity} ordered · {line.remaining} outstanding · {formatPkr(line.unitCostMinor)} per unit</p>
          {open && line.remaining > 0 && <div className="grid gap-2 sm:grid-cols-3">
            <label>Received units<input className={input} type="number" min="0" max={line.remaining} name={String(line.id)} /></label>
            <label>Lot number<input className={input} name={`lot-${line.id}`} maxLength={80} /></label>
            <label>Expiry date<input className={input} name={`expiry-${line.id}`} type="date" /></label>
          </div>}</div>)}
          {open && <p className="text-sm">Enter one lot per line per receipt. Receipts without lot and expiry go to unverified stock.</p>}
          {open && <div className="flex flex-wrap items-end gap-3"><label>Delivery reference<input className={input} name="reference" maxLength={120} required /></label><button className={button} disabled={busy}>Post receipt</button></div>}
        </form>
        {order.receipts.map(row => <p key={row.id}>Receipt #{row.id} · {row.reference} · {row.lines.reduce((sum, line) => sum + line.quantity, 0)} units · {dateTime(row.createdAt)}</p>)}
        {open && <button type="button" className="text-blue-700 underline" disabled={busy} onClick={() => { if (window.confirm('Close the outstanding quantities on this purchase order?')) void run({ action: 'close', orderId: order.id }, 'Purchase order closed.'); }}>Close outstanding order</button>}
      </section>;
    })}
    {data?.orders.length === 0 && <p>No purchase orders in this view.</p>}
  </>;
}

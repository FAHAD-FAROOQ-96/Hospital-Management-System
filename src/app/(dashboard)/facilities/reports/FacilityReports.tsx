'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Choice, Field, Narrative, WorkflowForm, WorkflowStatus, field } from '@/app/(dashboard)/operations/WorkflowForm';
import { button, dateTime, operationsJson, panel, useWorkspace } from '@/app/(dashboard)/operations/ui';
import { hospitalDate } from '@/modules/appointment/calendar';
import { formatPkr } from '@/lib/money';
import type { facilityReport } from '@/lib/facility-reports';

type Report = Awaited<ReturnType<typeof facilityReport>>;
const headers = [['appointments','Appointments'], ['admissions','Admissions'], ['discharges','Discharges and referrals'],
  ['issuedInvoices','Invoices'], ['netCollectionsMinor','Net collections'], ['sent','Confirmed outbound'], ['received','Accepted inbound'], ['declined','Declined outbound']] as const;

export default function FacilityReports() {
  const [range, setRange] = useState({ from: hospitalDate(), to: hospitalDate() });
  const path = '/api/facility/reports';
  const { data, error, message, busy, run } = useWorkspace<Report>(path, '?' + new URLSearchParams(range));
  const [packet, setPacket] = useState('');
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  async function exportReport(target: string) {
    setExporting(true); setExportError(''); setPacket('');
    try { setPacket((await operationsJson<{ packet: string }>(path, { action: 'export', target, ...range })).packet); }
    catch (error) { setExportError(error instanceof Error ? error.message : 'Unable to export report.'); }
    finally { setExporting(false); }
  }
  return <main className="mx-auto max-w-6xl space-y-4 bg-slate-50 p-6 text-slate-900">
    <header><h1 className="text-2xl font-bold">Facility reporting</h1>{data && <p>{data.facility.name} · {data.facility.code}</p>}
      <nav className="flex gap-4 text-blue-700 underline"><Link href="/facilities">Facilities</Link><Link href="/operations/reports">Local management reports</Link></nav>
    </header>
    <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
      event.preventDefault(); const form = new FormData(event.currentTarget);
      setRange({ from: field(form, 'from'), to: field(form, 'to') }); setPacket('');
    }}><Field name="from" title="From (PKT)" type="date" value={range.from} /><Field name="to" title="Through (PKT)" type="date" value={range.to} />
      <button className={button}>Run report</button></form>
    <WorkflowStatus error={error || exportError} message={message} loading={!data} />
    {data && <section className={panel}><h2 className="font-semibold">{range.from} to {range.to}</h2>
      <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead>
        <tr><th scope="col" className="p-2">Facility</th>{headers.map(([key, title]) => <th scope="col" className="p-2" key={key}>{title}</th>)}</tr>
      </thead><tbody>{data.rows.map(row => <tr className="border-t" key={row.source}>
        <th scope="row" className="p-2">{row.name} · {row.source}<p className="font-normal">{dateTime(row.generatedAt)}</p></th>
        {headers.map(([key]) => <td className="p-2 tabular-nums" key={key}>{key === 'netCollectionsMinor' ? formatPkr(row.metrics[key]) : row.metrics[key]}</td>)}
      </tr>)}</tbody></table></div>
      {data.peers.filter(peer => !data.rows.some(row => row.source === peer.code)).map(peer => <p className="text-sm" key={peer.code}>{peer.name} has no imported snapshot for this period.</p>)}
    </section>}
    {!!data?.peers.length && <div className="grid gap-3 sm:grid-cols-2">
      <WorkflowForm title="Generate report packet" busy={busy || exporting} onSubmit={form => void exportReport(field(form, 'target'))}>
        <Choice name="target" title="Receiving facility" choices={data.peers.map(peer => [peer.code, peer.name])} />
      </WorkflowForm>
      <WorkflowForm title="Import partner report" busy={busy} onSubmit={form => run({ action: 'import', packet: field(form, 'packet') }, 'Report imported. Select the matching reporting dates to compare it.')}>
        <Narrative name="packet" title="Partner report packet" />
      </WorkflowForm>
    </div>}
    {packet && <label className="block">Encrypted aggregate report packet<textarea readOnly className="block w-full rounded border p-2 font-mono text-xs" rows={4}
      value={packet} onFocus={event => event.target.select()} /></label>}
  </main>;
}

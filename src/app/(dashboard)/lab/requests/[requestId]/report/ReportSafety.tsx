'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Choice, Field, Narrative, WorkflowForm, WorkflowStatus, field } from '@/app/(dashboard)/operations/WorkflowForm';
import { dateTime, operationsJson, panel } from '@/app/(dashboard)/operations/ui';
import type { getLabReport } from '@/lib/actions/lab-result.actions';

type Report = Awaited<ReturnType<typeof getLabReport>>;
const flags: [string, string][] = [['', 'Unclassified'], ['NORMAL','Normal'], ['LOW','Low'], ['HIGH','High'], ['ABNORMAL','Abnormal'], ['NA','Not applicable']];

export default function ReportSafety({ id, report }: { id: number; report: Report }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const retry = useRef<{ signature: string; key: string } | null>(null);
  async function submit(data: object, notice: string) {
    setBusy(true); setMessage(''); setError('');
    try {
      await operationsJson(`/api/lab/orders/${id}/safety`, data);
      setMessage(notice); router.refresh(); return true;
    } catch (error) { setError(error instanceof Error ? error.message : 'Unable to save.'); return false; }
    finally { setBusy(false); }
  }
  async function correct(form: FormData) {
    const data = { action: 'correct', version: report.version, reason: field(form, 'reason'), textResult: field(form, 'text'),
      notes: field(form, 'notes'), criticalMessage: field(form, 'critical'),
      rows: report.rows.map((_, index) => ({ value: field(form, `value-${index}`), flag: field(form, `flag-${index}`) === 'UNCLASSIFIED' ? null : field(form, `flag-${index}`) })) };
    const signature = JSON.stringify(data);
    if (retry.current?.signature !== signature) retry.current = { signature, key: crypto.randomUUID() };
    if (await submit({ ...data, requestKey: retry.current.key }, 'Corrected report published.')) retry.current = null;
  }
  return <section className={panel}>
    <p>Report version {report.version}{report.version > 1 && ' · Corrected'}</p>
    <Link className="text-blue-700 underline" href="/lab/critical">Outstanding critical results</Link>
    <WorkflowStatus message={message} error={error} />
    {report.alerts.map(alert => <article className="space-y-2 rounded border border-red-300 p-3" key={alert.id}>
      <h3 className="font-semibold">Critical result · Version {alert.version}{alert.version !== report.version && ' · Superseded report'}</h3>
      <p className="whitespace-pre-wrap">{alert.message}</p><p>{alert.authorName} · {dateTime(alert.flaggedAt)}</p>
      {alert.acknowledgement ? <p>Acknowledged by {alert.acknowledgement.actorName} · {dateTime(alert.acknowledgement.acknowledgedAt)} · {alert.acknowledgement.note}</p> :
        report.canManage ? <p>Awaiting acknowledgement by the ordering doctor.</p> : <WorkflowForm title="Acknowledge critical result" busy={busy} onSubmit={form =>
          void submit({ action: 'acknowledge', alertId: alert.id, note: field(form, 'note') }, 'Critical result acknowledged.')}><Narrative name="note" title="Acknowledgement note" /></WorkflowForm>}
    </article>)}
    {report.canManage && !report.alerts.some(alert => alert.version === report.version) && <WorkflowForm title="Flag critical result" busy={busy} onSubmit={form =>
      void submit({ action: 'flag', version: report.version, message: field(form, 'message') }, 'Critical alert recorded.')}>
      <Narrative name="message" title="Critical result and communication details" />
    </WorkflowForm>}
    {!!report.revisions.length && <details><summary>Report version history</summary>
      <div className="space-y-3">{[...report.revisions, { version: 1, reason: 'Original release', authorName: null, publishedAt: null, ...report.original }].map(snapshot =>
        <article key={snapshot.version} className="rounded border p-3"><h3 className="font-semibold">Version {snapshot.version} · {snapshot.reason}</h3>
          {snapshot.publishedAt && <p>{snapshot.authorName} · {dateTime(snapshot.publishedAt)}</p>}
          {snapshot.rows.map((row, index) => <p key={index}>{row.parameterName} · {row.value ?? '—'} {row.unit} {row.flag && ` · ${row.flag}`}</p>)}
          <p className="whitespace-pre-wrap">{snapshot.textResult}</p><p className="whitespace-pre-wrap">{snapshot.notes}</p>
        </article>)}</div>
    </details>}
    {report.canManage && <details key={report.version}><summary className="font-medium">Publish a report correction</summary>
      <WorkflowForm title="Publish correction" busy={busy} onSubmit={form => void correct(form)}>
        <Narrative name="reason" title="Reason for correction" />
        {report.rows.map((row, index) => <div key={index} className="grid gap-2 sm:grid-cols-2">
          <Field name={`value-${index}`} title={`${row.parameterName}${row.unit ? ` (${row.unit})` : ''}`} value={row.value ?? ''} optional={!row.required} />
          <Choice name={`flag-${index}`} title={`Flag for ${row.parameterName}`} choices={[['UNCLASSIFIED','Unclassified'], ...flags.slice(1)]} value={row.flag ?? 'UNCLASSIFIED'} />
        </div>)}
        <Narrative name="text" title="Result narrative" optional value={report.textResult} />
        <Narrative name="notes" title="Report notes" optional value={report.resultNotes} />
        <Narrative name="critical" title="Critical alert for this corrected version" optional />
      </WorkflowForm>
    </details>}
  </section>;
}

'use client';

import { Narrative, WorkflowForm, WorkflowStatus, field } from '@/app/(dashboard)/operations/WorkflowForm';
import { dateTime, panel, useWorkspace } from '@/app/(dashboard)/operations/ui';

export default function PrescriptionAddenda({ id }: { id: number }) {
  const { data, busy, error, message, run } = useWorkspace<{ canSign: boolean; addenda: {
    id: number; reason: string; content: string; signerName: string; signedAt: string;
  }[] }>('/api/prescriptions/' + id + '/addenda');
  return <section className={panel}>
    <h2 className="font-semibold">Signed prescription addenda</h2>
    <WorkflowStatus error={error} message={message} loading={!data} />
    {data?.addenda.map(row => <article key={row.id} className="border-t pt-2">
      <p className="font-medium">{row.reason}</p><p className="whitespace-pre-wrap">{row.content}</p>
      <p className="text-sm">{row.signerName} · {dateTime(row.signedAt)}</p>
    </article>)}
    {data?.canSign && <div className="no-print"><WorkflowForm busy={busy} title="Sign addendum" onSubmit={form =>
      void run({ reason: field(form, 'reason'), content: field(form, 'content'), requestKey: crypto.randomUUID() }, 'Addendum signed.')}>
      <p className="text-sm">An addendum records a clinical clarification. Medication quantities and fulfillment records stay as originally recorded.</p>
      <Narrative name="reason" title="Reason for the addendum" />
      <Narrative name="content" title="Clinical clarification" />
    </WorkflowForm></div>}
  </section>;
}

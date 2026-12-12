'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Choice, Narrative, WorkflowForm, WorkflowStatus, field } from '@/app/(dashboard)/operations/WorkflowForm';
import { operationsJson } from '@/app/(dashboard)/operations/ui';

export default function SupplyRequestDecision({ id, kind, status }: { id: number; kind: 'medicine' | 'test'; status: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!['PENDING', 'APPROVED'].includes(status)) return null;
  return <details><summary className="cursor-pointer text-blue-700">Review request</summary>
    <WorkflowStatus error={error} message="" />
    <WorkflowForm busy={busy} title="Save decision" onSubmit={async form => {
      setBusy(true);
      setError('');
      try {
        await operationsJson('/api/operations/requests', { kind, id, status: field(form, 'status'), note: field(form, 'note') });
        router.refresh();
      } catch (problem) {
        setError(problem instanceof Error ? problem.message : 'Unable to save the decision.');
      } finally { setBusy(false); }
    }}>
      <Choice name="status" title="Decision" choices={status === 'PENDING' ? [['APPROVED', 'Approve'], ['REJECTED', 'Reject']] : [['COMPLETED', 'Record item availability']]} />
      <Narrative name="note" title="Reason or fulfillment reference" />
    </WorkflowForm>
  </details>;
}

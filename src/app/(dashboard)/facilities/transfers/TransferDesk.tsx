'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Choice, Field, Narrative, WorkflowForm, WorkflowStatus, field, integer } from '@/app/(dashboard)/operations/WorkflowForm';
import { dateTime, operationsJson, panel, useWorkspace } from '@/app/(dashboard)/operations/ui';
import type { Handoff } from '@/lib/facility-packets';

type Person = { firstName: string | null; lastName: string | null };
type Stay = { id: number; patient: Person };
type TransferData = { facility: { name: string; code: string }; peers: { code: string; name: string; url: string }[];
  outbound: { id: string; target: string; stay: Stay; packet: string; createdAt: string; completedAt: string | null; cancelledAt: string | null; destinationStay: number | null }[];
  inbound: { id: string; source: string; stay: Stay; sourceStay: number; handoff: string; receipt: string; acceptedAt: string }[];
  declines: { id: string; source: string; reason: string; receipt: string; declinedAt: string }[] };
function Packet({ content, title }: { content: string; title: string }) {
  return <label className="block text-sm">{title}<textarea readOnly value={content} onFocus={event => event.target.select()}
    className="block w-full rounded border bg-slate-50 p-2 font-mono text-xs" rows={3} /></label>;
}

export default function TransferDesk({ stayId }: { stayId?: string }) {
  const path = '/api/facility/transfers';
  const { data, busy, message, error, run } = useWorkspace<TransferData>(path, stayId ? '?' + new URLSearchParams({ stayId }) : '');
  const [preview, setPreview] = useState<{ source: string; handoff: Handoff; alreadyReceived: boolean; packet: string } | null>(null);
  const [previewError, setPreviewError] = useState('');
  const [loadingPreview, setLoadingPreview] = useState(false);
  async function inspect(form: FormData) {
    setLoadingPreview(true); setPreview(null); setPreviewError('');
    const packet = field(form, 'packet');
    try {
      const result = await operationsJson<Omit<NonNullable<typeof preview>, 'packet'>>(path, { action: 'preview', packet });
      setPreview({ ...result, packet });
    } catch (error) { setPreviewError(error instanceof Error ? error.message : 'Unable to read the packet.'); }
    finally { setLoadingPreview(false); }
  }
  async function respond(payload: object, notice: string) {
    if (await run(payload, notice)) setPreview(null);
  }
  return <main className="mx-auto max-w-5xl space-y-4 bg-slate-50 p-6 text-slate-900">
    <header><h1 className="text-2xl font-bold">Patient transfers</h1>{data && <p>{data.facility.name} · {data.facility.code}</p>}
      <nav className="flex flex-wrap gap-4 text-blue-700 underline"><Link href="/facilities">Facilities</Link><Link href="/facilities/transfers">All my transfers</Link>
        {stayId && <Link href={`/care/${stayId}`}>Return to care episode</Link>}</nav>
    </header>
    <WorkflowStatus error={error || previewError} message={message} loading={!data} />
    {data && !data.peers.length ? <p>No partner facilities configured.</p> : !!data?.peers.length && <>
      <details className={panel} open={!!stayId}><summary className="font-semibold">Offer a transfer</summary>
        <WorkflowForm busy={busy} title="Generate handoff packet" onSubmit={form => run({ action: 'offer', stay: integer(form, 'stay'),
          target: field(form, 'target'), reason: field(form, 'reason'), handoff: field(form, 'handoff') }, 'Handoff packet created.')}>
          <Field name="stay" title="Active care episode number" type="number" min={1} value={stayId} />
          <Choice name="target" title="Receiving facility" choices={data.peers.map(peer => [peer.code, peer.name + ' · ' + peer.code])} />
          <Narrative name="reason" title="Transfer reason" /><Narrative name="handoff" title="Clinical handoff summary" />
        </WorkflowForm>
      </details>
      <details className={panel}><summary className="font-semibold">Review an incoming handoff</summary>
        <WorkflowForm busy={busy || loadingPreview} title="Review handoff packet" onSubmit={form => void inspect(form)}>
          <Narrative name="packet" title="Handoff packet" />
        </WorkflowForm>
        {preview && <div className="space-y-3 border-t pt-3">
          <h3 className="font-semibold">{preview.handoff.patient.firstName} {preview.handoff.patient.lastName} · From {preview.source}</h3>
          <p>Source stay #{preview.handoff.stay}{preview.handoff.patient.dateOfBirth && ` · Born ${preview.handoff.patient.dateOfBirth}`}</p>
          <p className="whitespace-pre-wrap">{preview.handoff.reason}</p><p className="whitespace-pre-wrap">{preview.handoff.handoff}</p>
          {preview.alreadyReceived ? <p>This transfer has already been accepted. Its receipt is available to the receiving doctor.</p> : <>
            <WorkflowForm busy={busy} title="Accept transfer" onSubmit={form => void respond({ action: 'accept', packet: preview.packet,
              patientId: integer(form, 'patient') || undefined, identityVerified: form.has('verified') }, 'Transfer accepted. Send the receipt to the referring team.')}>
              <Field name="patient" title="Existing local patient number, if verified" type="number" min={1} optional />
              <label className="block"><input name="verified" type="checkbox" required /> I verified the patient identity and checked for an existing local record</label>
            </WorkflowForm>
            <WorkflowForm busy={busy} title="Decline transfer" onSubmit={form => void respond({ action: 'decline', packet: preview.packet, reason: field(form, 'reason') }, 'Transfer declined. Send the receipt to the referring team.')}>
              <Narrative name="reason" title="Reason for declining" />
            </WorkflowForm>
          </>}
        </div>}
      </details>
      <details className={panel}><summary className="font-semibold">Confirm a receiving facility’s receipt</summary>
        <WorkflowForm busy={busy} title="Confirm transfer receipt" onSubmit={form => run({ action: 'confirm', packet: field(form, 'packet') }, 'Transfer receipt recorded.')}>
          <Narrative name="packet" title="Receiving facility receipt" />
          <p className="text-sm">Confirm an accepted receipt when the patient has left this facility. Confirmation closes the originating stay as referred.</p>
        </WorkflowForm>
      </details>
    </>}
    {data && <section className={panel}><h2 className="font-semibold">Outgoing transfers</h2>
      {data.outbound.length === 0 && <p>No outgoing transfers.</p>}
      {data.outbound.map(row => <article className="space-y-2 border-t pt-2" key={row.id}>
        <p><Link className="text-blue-700 underline" href={`/care/${row.stay.id}`}>Stay #{row.stay.id}</Link> · {row.stay.patient.firstName} {row.stay.patient.lastName} · {row.target}</p>
        <p>{row.completedAt ? `Confirmed ${dateTime(row.completedAt)} · Receiving stay #${row.destinationStay}` : row.cancelledAt ? `Declined ${dateTime(row.cancelledAt)}` : `Offered ${dateTime(row.createdAt)} · Awaiting receipt`}</p>
        {!row.completedAt && !row.cancelledAt && <>
          <Packet content={row.packet} title="Encrypted handoff packet for the receiving team" />
          <WorkflowForm busy={busy} title="Reissue handoff packet" onSubmit={() => run({ action: 'reissue', id: row.id }, 'Handoff reissued with a new expiry.')} />
        </>}
      </article>)}
    </section>}
    {data && <section className={panel}><h2 className="font-semibold">Incoming transfers</h2>
      {!data.inbound.length && !data.declines.length && <p>No incoming transfers.</p>}
      {data.inbound.map(row => <article className="space-y-2 border-t pt-2" key={row.id}>
        <p><Link className="text-blue-700 underline" href={`/care/${row.stay.id}`}>Receiving stay #{row.stay.id}</Link> · {row.stay.patient.firstName} {row.stay.patient.lastName} · {row.source}</p>
        <p className="whitespace-pre-wrap">{row.handoff}</p><Packet content={row.receipt} title="Receipt to send to the referring team" />
      </article>)}
      {data.declines.map(row => <article className="space-y-2 border-t pt-2" key={row.id}>
        <p>Declined transfer from {row.source} · {dateTime(row.declinedAt)}</p><p>{row.reason}</p>
        <Packet content={row.receipt} title="Decline receipt to send to the referring team" />
      </article>)}
    </section>}
  </main>;
}

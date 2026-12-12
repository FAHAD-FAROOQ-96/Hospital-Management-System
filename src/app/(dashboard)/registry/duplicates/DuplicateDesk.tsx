'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Narrative, WorkflowForm, WorkflowStatus, field } from '@/app/(dashboard)/operations/WorkflowForm';
import { dateTime, operationsJson, panel } from '@/app/(dashboard)/operations/ui';
import type { readDuplicateReview } from '@/lib/patient-merge';

type Review = Awaited<ReturnType<typeof readDuplicateReview>>;
type Comparison = Extract<Review, { kind: 'comparison' }>;
type Card = Comparison['source'];

const mrn = (id: number) => 'PAT-' + String(id).padStart(5, '0');
const registry = (id: number) => '/registry?q=' + mrn(id);
const compare = (source: number, target?: number) => '/registry/duplicates?source=' + source + (target ? '&target=' + target : '');
const name = (p: { firstName: string | null; lastName: string | null }) => [p.firstName, p.lastName].filter(Boolean).join(' ') || 'Name needed';

const countLabels = {
  appointments: 'Appointments', careStays: 'Care episodes', prescriptions: 'Prescriptions', labTestRequests: 'Lab orders',
  allergies: 'Allergies', medicineRequests: 'Medicine requests', testRequests: 'Test requests', payerCoverages: 'Payer policies',
  theatreCases: 'Theatre cases', maternityCases: 'Maternity cases', bloodRequests: 'Blood requests', mergedPatients: 'Earlier merges',
} satisfies Record<keyof Card['_count'], string>;

function RecordCard({ patient, heading }: { patient: Card; heading: string }) {
  return <article className={panel}>
    <h2 className="font-semibold">{heading} · {mrn(patient.id)}</h2>
    <p>{name(patient)}</p>
    <dl className="grid grid-cols-2 gap-1 text-sm">
      {[
        ['Date of birth', patient.dateOfBirth], ['CNIC', patient.cnic], ['Phone', patient.phone], ['Gender', patient.gender],
        ['Address or location', patient.location], ['Portal account linked', patient.portalLinked ? 'Yes' : 'No'],
        ['Pending portal invitation', patient.portalInvitation ? 'Yes' : 'No'], ['Facility identity', patient.facilityLinked ? 'On file' : '—'],
        ['Signed birth record', patient.hasBirthRecord ? 'On file' : '—'], ['Invoices', patient.invoiceCount],
        ...Object.entries(countLabels).map(([key, label]) => [label, patient._count[key as keyof Card['_count']]]),
      ].map(([label, value]) => <div className="contents" key={label}><dt className="text-slate-600">{label}</dt><dd>{value ?? '—'}</dd></div>)}
    </dl>
  </article>;
}

function ComparePair({ result }: { result: Comparison }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [outcome, setOutcome] = useState<{ dismissed?: boolean; patientId?: number } | null>(null);
  const { source, target, blockers, dismissal } = result;

  async function submit(form: FormData, action: 'merge' | 'dismiss') {
    setError('');
    setBusy(true);
    try {
      const payload = { action, sourceId: source.id, targetId: target.id, reason: field(form, 'reason'),
        ...(action === 'merge' ? { verified: form.has('verified'), reviewToken: result.reviewToken, requestKey: crypto.randomUUID() } : {}) };
      setOutcome(await operationsJson('/api/patient/duplicates', payload));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Unable to save the review.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="space-y-4">
    <WorkflowStatus error={error} message={outcome?.patientId ? 'Patient records merged.' : outcome?.dismissed ? 'Recorded as different patients.' : ''} />
    {outcome?.patientId && <Link className="text-blue-700 underline" href={registry(outcome.patientId)}>Find surviving record {mrn(outcome.patientId)} in the registry</Link>}
    {outcome?.dismissed && <Link className="text-blue-700 underline" href={compare(source.id)}>Review other candidates</Link>}
    <div className="grid gap-4 lg:grid-cols-2">
      <RecordCard patient={source} heading="Record to archive" />
      <RecordCard patient={target} heading="Record to keep" />
    </div>
    {!outcome && <>
      <Link className="text-blue-700 underline" href={compare(target.id, source.id)}>Swap which record to keep</Link>
      {dismissal && <p className={panel}>Previously marked as different patients by {dismissal.actorName} · {dismissal.reason}</p>}
      {blockers.length > 0 ? <section className={panel}>
        <h2 className="font-semibold">Resolve before merging</h2>
        <ul className="list-disc pl-5">{blockers.map(blocker => <li key={blocker}>{blocker}</li>)}</ul>
      </section> : <WorkflowForm busy={busy} title="Merge patient records" onSubmit={form => void submit(form, 'merge')}>
        <p className="text-sm">The surviving profile keeps its populated fields and fills blanks from the archived profile. Existing portal access and invitations for both records are revoked until staff verify enrollment again.</p>
        <label className="block text-sm"><input type="checkbox" name="verified" required /> I verified that both records belong to the same person and confirmed which record to keep.</label>
        <Narrative name="reason" title="Identity verification and merge reason" />
      </WorkflowForm>}
      {!dismissal && <WorkflowForm busy={busy} title="Mark as different patients" onSubmit={form => void submit(form, 'dismiss')}>
        <Narrative name="reason" title="Reason these records belong to different patients" />
      </WorkflowForm>}
    </>}
  </div>;
}

export default function DuplicateDesk({ result }: { result: Review }) {
  if (result.kind === 'comparison') return <ComparePair result={result} />;
  if (result.kind === 'recent') return <section className={panel}>
    <h2 className="font-semibold">Recent merges</h2>
    {result.recent.length ? <ul className="space-y-3">{result.recent.map(merge => <li key={merge.sourceId}>
      <Link className="text-blue-700 underline" href={registry(merge.sourceId)}>{mrn(merge.sourceId)} to {mrn(merge.targetId)}</Link>
      <p className="text-sm">{merge.actorName}{merge.completedAt && ' · ' + dateTime(new Date(merge.completedAt).toISOString())} · {merge.reason}</p>
    </li>)}</ul> : <p>No patient merges recorded.</p>}
  </section>;

  return <section className={panel}>
    <h2 className="font-semibold">Possible matches for {mrn(result.source.id)} · {name(result.source)}</h2>
    <p className="text-sm">A shared phone number, name, or date of birth can belong to different people. Verify identity before merging.</p>
    {result.candidates.length ? <ul className="space-y-2">{result.candidates.map(candidate => <li key={candidate.id} className="border-t pt-2">
      <Link className="text-blue-700 underline" href={compare(result.source.id, candidate.id)}>Compare with {mrn(candidate.id)} · {name(candidate)}</Link>
      <p className="text-sm">{candidate.signals.join(' · ')}</p>
    </li>)}</ul> : <p>No suggested matches. Enter a second patient number to compare manually.</p>}
  </section>;
}

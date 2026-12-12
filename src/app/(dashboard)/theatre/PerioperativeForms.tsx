'use client';

import { Narrative, Field, WorkflowForm, field } from '@/app/(dashboard)/operations/WorkflowForm';

type Entry = { action: string; title: string; fields: { name: string; label: string; short?: boolean }[] };
const entries = {
  prepare: { action: 'prepare', title: 'Record pre-operative checks', fields: [
    { name: 'consentReference', label: 'Consent record reference', short: true }, { name: 'notes', label: 'Preparation notes' },
  ] },
  pre: { action: 'anaesthesia-pre', title: 'Sign pre-anaesthesia assessment', fields: [
    { name: 'assessment', label: 'Assessment' }, { name: 'plan', label: 'Anaesthesia plan' },
  ] },
  start: { action: 'start', title: 'Record procedure start', fields: [{ name: 'briefing', label: 'Team briefing record' }] },
  intra: { action: 'intraoperative', title: 'Record intraoperative nursing note', fields: [{ name: 'notes', label: 'Intraoperative notes' }] },
  operation: { action: 'operation', title: 'Sign operative record and move to recovery', fields: [
    { name: 'performed', label: 'Procedure performed' }, { name: 'findings', label: 'Operative findings' },
    { name: 'outcome', label: 'Outcome and complications' }, { name: 'postoperativePlan', label: 'Postoperative plan' },
  ] },
  post: { action: 'anaesthesia-post', title: 'Sign anaesthesia record', fields: [
    { name: 'technique', label: 'Technique recorded' }, { name: 'course', label: 'Anaesthesia course' }, { name: 'recoveryPlan', label: 'Recovery plan' },
  ] },
  handoff: { action: 'handoff', title: 'Record recovery handoff and complete case', fields: [
    { name: 'destination', label: 'Handoff destination', short: true }, { name: 'receivedBy', label: 'Receiving clinician', short: true },
    { name: 'recoveryNotes', label: 'Recovery and handoff notes' },
  ] },
  addendum: { action: 'addendum', title: 'Sign addendum', fields: [
    { name: 'reason', label: 'Addendum reason' }, { name: 'notes', label: 'Addendum text' },
  ] },
} satisfies Record<string, Entry>;

export default function PerioperativeForms({ id, status, job, hasAnaesthetist, logged, busy, run }: {
  id: number; status: string; job: 'nurse' | 'surgeon' | 'anaesthetist'; hasAnaesthetist: boolean; logged: string[];
  busy: boolean; run: (data: object, message: string) => Promise<boolean>;
}) {
  const available: Entry[] = [];
  if (job === 'nurse' && status === 'SCHEDULED') available.push(entries.prepare);
  if (job === 'anaesthetist' && status === 'PREPARED' && !logged.includes('ANAESTHESIA_PRE')) available.push(entries.pre);
  if (job === 'surgeon' && status === 'PREPARED' && (!hasAnaesthetist || logged.includes('ANAESTHESIA_PRE'))) available.push(entries.start);
  if (job === 'nurse' && status === 'IN_PROGRESS') available.push(entries.intra);
  if (job === 'surgeon' && status === 'IN_PROGRESS') available.push(entries.operation);
  if (job === 'anaesthetist' && ['IN_PROGRESS', 'RECOVERY'].includes(status) && !logged.includes('ANAESTHESIA_POST')) available.push(entries.post);
  if (job === 'nurse' && status === 'RECOVERY' && (!hasAnaesthetist || logged.includes('ANAESTHESIA_POST'))) available.push(entries.handoff);
  if (['IN_PROGRESS', 'RECOVERY', 'COMPLETED'].includes(status)) available.push(entries.addendum);
  return <>
    {job === 'surgeon' && status === 'PREPARED' && hasAnaesthetist && !logged.includes('ANAESTHESIA_PRE') && <p>Waiting for the pre-anaesthesia assessment.</p>}
    {job === 'nurse' && status === 'RECOVERY' && hasAnaesthetist && !logged.includes('ANAESTHESIA_POST') && <p>Waiting for the anaesthesia record before handoff.</p>}
    {available.map(entry => <details key={entry.action} className="rounded border p-3">
      <summary className="cursor-pointer font-medium">{entry.title}</summary>
      <WorkflowForm title={entry.title} busy={busy} onSubmit={form => void run({ action: entry.action, id,
        ...Object.fromEntries(entry.fields.map(({ name }) => [name, field(form, name)])),
        ...(entry.action === 'prepare' ? { identityVerified: form.get('identity') === 'on', siteVerified: form.get('site') === 'on' } : {}),
      }, 'Perioperative entry saved.')}>
        {entry.action === 'prepare' && <div className="space-y-2">
          <label className="block"><input type="checkbox" name="identity" required /> Patient identity verified</label>
          <label className="block"><input type="checkbox" name="site" required /> Procedure and site verified</label>
        </div>}
        {entry.fields.map(({ name, label, short }) => short ? <Field key={name} name={name} title={label} /> : <Narrative key={name} name={name} title={label} />)}
      </WorkflowForm>
    </details>)}
  </>;
}

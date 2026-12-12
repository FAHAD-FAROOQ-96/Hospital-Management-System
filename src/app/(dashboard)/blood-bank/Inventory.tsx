'use client';

import Link from 'next/link';
import { Choice, Field, Narrative, WorkflowForm, field, integer } from '@/app/(dashboard)/operations/WorkflowForm';
import { bloodComponents, bloodGroups } from '@/lib/blood-bank-fields';
import { dateTime, label, panel } from '@/app/(dashboard)/operations/ui';
import { Activity, pkTime, unitLabel, type Event, type Run, type Unit } from './shared';

type Donor = { id: number; reference: string; firstName: string; lastName: string; phone: string | null; active: boolean };
export type StockView = { donors: Donor[]; units: (Unit & { donationRef: string; collectedAt: string; donor: { reference: string }; events?: Event[]; expired: boolean })[];
  counts: { status: string; _count: { _all: number } }[]; expiredAvailable: number };

export default function Inventory({ data, busy, run, lab, unitId }: { data: StockView; busy: boolean; run: Run; lab: boolean; unitId?: string }) {
  const donors = data.donors.filter(row => row.active).map((row): [number, string] => [row.id, row.reference + ' · ' + row.firstName + ' ' + row.lastName]);
  const available = (data.counts.find(row => row.status === 'AVAILABLE')?._count._all ?? 0) - data.expiredAvailable;
  return <>
    <section className={panel}><h2 className="font-semibold">Inventory totals</h2>
      <p>{available} available · {data.expiredAvailable} expired pending disposal</p>
      {data.counts.filter(row => row.status !== 'AVAILABLE').map(row => <span className="mr-4 inline-block text-sm" key={row.status}>{label(row.status)} · {row._count._all}</span>)}
    </section>
    {!unitId && <>
      <details className={panel}><summary className="font-semibold">Register donor</summary><WorkflowForm busy={busy} title="Save donor" onSubmit={form => run({
        action: 'donor', reference: field(form, 'reference'), firstName: field(form, 'first'), lastName: field(form, 'last'), phone: field(form, 'phone') || undefined,
      }, 'Donor registered.')}>
        <Field name="reference" title="Donor reference" /><Field name="first" title="Donor first name" /><Field name="last" title="Donor last name" />
        <Field name="phone" title="Contact number" optional />
      </WorkflowForm></details>
      <details className={panel}><summary className="font-semibold">Donor directory</summary>
        {!data.donors.length && <p>No donors found.</p>}
        {data.donors.map(row => <article className="border-t pt-2" key={row.id}>
          <p>{row.reference} · {row.firstName} {row.lastName} · {row.active ? 'Active' : 'Inactive'}{row.phone && ` · ${row.phone}`}</p>
          <details><summary>{row.active ? 'Deactivate donor' : 'Reactivate donor'}</summary>
            <WorkflowForm busy={busy} title="Save donor status" onSubmit={form => run({ action: 'donor-status', donorId: row.id, active: !row.active,
              notes: field(form, 'notes') }, 'Donor status saved.')}><Narrative name="notes" title="Donor status reason" /></WorkflowForm>
          </details>
        </article>)}
      </details>
      {!!donors.length && <details className={panel}><summary className="font-semibold">Receive a blood unit</summary><WorkflowForm busy={busy} title="Receive unit into quarantine" onSubmit={form => run({
        action: 'receive', donorId: integer(form, 'donor'), identifier: field(form, 'identifier'), donationRef: field(form, 'donation'),
        component: field(form, 'component'), group: field(form, 'group'), storage: field(form, 'storage'),
        collectedAt: pkTime(field(form, 'collection')), expiresAt: pkTime(field(form, 'expiry')),
      }, 'Unit received into quarantine.')}>
        <Choice name="donor" title="Registered donor" choices={donors} />
        <Field name="identifier" title="Unit identifier" /><Field name="donation" title="Donation reference" />
        <Choice name="component" title="Blood component" choices={bloodComponents.map(value => [value, label(value)])} />
        <Choice name="group" title="Recorded unit group" choices={bloodGroups.map(value => [value, value])} />
        <Field name="storage" title="Storage location" /><Field name="collection" title="Collection time (PKT)" type="datetime-local" />
        <Field name="expiry" title="Expiry time (PKT)" type="datetime-local" />
      </WorkflowForm></details>}
    </>}
    {data.units.length === 0 && <p>No blood units found.</p>}
    {data.units.map(row => <article className={panel} key={row.id}>
      <h2 className="font-semibold"><Link className="text-blue-700 underline" href={`/blood-bank?unitId=${row.id}`}>{row.identifier}</Link> · {label(row.status)}
        {['QUARANTINED', 'AVAILABLE', 'RESERVED', 'ISSUED'].includes(row.status) && row.expired && ' · Expired'}</h2>
      <p>{unitLabel(row)} · {row.storage}</p><p>Donor {row.donor.reference} · Donation {row.donationRef} · Collected {dateTime(row.collectedAt)}</p>
      {row.events && <>
        <Activity events={row.events} title="Unit traceability" linkRequests />
        {lab && row.status === 'QUARANTINED' && <details><summary>Record laboratory release decision</summary>
          <WorkflowForm busy={busy} title="Save screening decision" onSubmit={form => run({ action: 'screen', unitId: row.id,
            result: field(form, 'result'), reportRef: field(form, 'report'), notes: field(form, 'notes') }, 'Screening decision recorded.')}>
            <Choice name="result" title="Laboratory decision" choices={[[ 'ACCEPTED', 'Accept and release unit'], ['REJECTED', 'Reject and discard unit']]} />
            <Field name="report" title="Screening report reference" /><Narrative name="notes" title="Screening notes" />
          </WorkflowForm></details>}
        {['QUARANTINED', 'AVAILABLE'].includes(row.status) && <details><summary>Record disposal</summary>
          <WorkflowForm busy={busy} title="Discard unit" onSubmit={form => run({ action: 'discard', unitId: row.id, notes: field(form, 'notes') }, 'Unit discarded.')}>
            <Narrative name="notes" title="Disposal reason" />
          </WorkflowForm></details>}
      </>}
    </article>)}
  </>;
}

'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { Field, Narrative, WorkflowForm, WorkflowStatus, field } from '@/app/(dashboard)/operations/WorkflowForm';
import { dateTime, input, label, panel, useWorkspace } from '@/app/(dashboard)/operations/ui';
import { icuFields } from '@/lib/icu-fields';
import type { readIcu } from '@/lib/icu';

type Serialized<T> = T extends Date ? string : T extends object ? { [K in keyof T]: Serialized<T[K]> } : T;
type Chart = Awaited<ReturnType<typeof readIcu>>;
const utc = (value: string) => value.length === 16 ? value + ':00+05:00' : value + '+05:00';

export default function IcuChart({ id, selected, page, doctor, initial }: {
  id: number; selected?: number; page: number; doctor: boolean; initial: Chart;
}) {
  const path = `/care/${id}/icu`;
  const query = new URLSearchParams({ page: String(page), ...(selected ? { episodeId: String(selected) } : {}) });
  const { data, busy, error, message, run } = useWorkspace<Serialized<Chart>>('/api' + path, '?' + query, JSON.parse(JSON.stringify(initial)));
  const retry = useRef<{ signature: string; requestKey: string } | null>(null);
  const [formKey, reset] = useState(0);
  async function observe(form: FormData) {
    const timestamp = field(form, 'observedAt');
    const measurements = Object.fromEntries(icuFields.flatMap(({ key }) => field(form, key) === '' ? [] : [[key, Number(field(form, key))]]));
    const payload = { action: 'observe', measurements, support: field(form, 'support'), notes: field(form, 'notes'), escalation: field(form, 'escalation') };
    const signature = JSON.stringify([timestamp, payload]);
    if (retry.current?.signature !== signature) retry.current = { signature, requestKey: crypto.randomUUID() };
    const { requestKey } = retry.current;
    const observedAt = timestamp ? utc(timestamp) : undefined;
    if (await run({ ...payload, requestKey, observedAt }, 'ICU observation recorded.')) {
      retry.current = null;
      reset(value => value + 1);
    }
  }
  if (!data) return <WorkflowStatus error={error} message={message} loading />;
  const { episode, episodes, observations, alerts, stay } = data;
  const bed = stay.occupancy?.bed;
  const canRecord = episode && !episode.endedAt && bed?.ward.kind === 'ICU' && !stay.endedAt;
  const episodeLink = (episodeId: number, p = 1) => `${path}?episodeId=${episodeId}&page=${p}`;
  return <main className="mx-auto max-w-6xl space-y-4 bg-slate-50 p-5 text-slate-900">
    <header className="space-y-2"><h1 className="text-2xl font-bold">ICU monitoring</h1>
      <p>{stay.patient.firstName} {stay.patient.lastName} · Patient #{stay.patient.id} · Care episode #{id}</p>
      {bed && <p>Current bed · {bed.ward.name} · {bed.label}</p>}
      <nav className="flex gap-4 text-blue-700 underline"><Link href={`/care/${id}`}>Care episode</Link><Link href="/care?view=icu">ICU board</Link></nav>
    </header>
    <WorkflowStatus message={message} error={error} />
    {!episode && <p>No ICU admissions recorded for this care episode.</p>}
    {episode && <>
      <section className={panel}><h2 className="font-semibold">ICU admissions</h2>
        <ul className="space-y-1">{episodes.map(row => <li key={row.id}><Link className="text-blue-700 underline" aria-current={row.id === episode.id ? 'page' : undefined}
          href={episodeLink(row.id)}>ICU admission #{row.id} · {dateTime(row.startedAt)}</Link>
          {row.endedAt ? ` · ${label(row.disposition ?? 'Closed')} · ${dateTime(row.endedAt)}` : ' · Current'}</li>)}</ul>
      </section>
      {canRecord && <section className={panel}><h2 className="font-semibold">Record monitoring observation</h2>
        <WorkflowForm key={formKey} title="Save ICU observation" busy={busy} onSubmit={form => void observe(form)}>
          <Field name="observedAt" title="Measurement time (PKT, leave blank for now)" type="datetime-local" optional />
          <fieldset className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><legend className="font-medium">Measured values</legend>
            {icuFields.map(({ key, label, max, step }) => <label className="block text-sm" key={key}>{label}
              <input className={input} name={key} type="number" min={0} max={max} step={step} />
            </label>)}
          </fieldset>
          <Narrative name="support" title="Support and devices in use" optional />
          <Narrative name="notes" title="Monitoring notes" optional />
          <Narrative name="escalation" title="Escalation to attending doctor, if needed" optional />
        </WorkflowForm>
      </section>}
      {!!alerts.length && <section className={panel}><h2 className="font-semibold text-red-800">Escalations awaiting acknowledgement</h2>
        {alerts.map(row => <article className="space-y-2 rounded border border-red-300 p-3" key={row.id}>
          <h3 className="font-medium">Observation #{row.id} · {dateTime(row.observedAt)} · {row.actorName}</h3>
          <p className="whitespace-pre-wrap">{row.escalation}</p>
          {doctor && <WorkflowForm title="Acknowledge escalation" busy={busy} onSubmit={form =>
            run({ action: 'acknowledge', observationId: row.id, note: field(form, 'note') }, 'ICU escalation acknowledged.')}>
            <Narrative name="note" title="Acknowledgement note" />
          </WorkflowForm>}
        </article>)}
      </section>}
      <section className={panel}><h2 className="font-semibold">Observation history · ICU admission #{episode.id}</h2>
        {observations.length > 0 ? <div className="overflow-x-auto"><table className="w-full border-collapse text-left text-sm">
          <thead><tr><th className="p-2">Observed / recorded</th>{icuFields.map(({ key, label }) => <th className="p-2" key={key}>{label}</th>)}<th className="min-w-56 p-2">Clinical notes</th></tr></thead>
          <tbody>{observations.map(row => <tr className="align-top border-t" key={row.id}>
            <th scope="row" className="p-2 text-left font-medium"><p>{dateTime(row.observedAt)}</p><p className="font-normal">Entered {dateTime(row.recordedAt)} · {row.actorName}</p></th>
            {icuFields.map(({ key }) => <td className="p-2 tabular-nums" key={key}>{row.measurements[key] ?? '—'}</td>)}
            <td className="space-y-2 whitespace-pre-wrap p-2">
              {row.support && <p><strong>Support and devices</strong><br />{row.support}</p>}
              {row.notes && <p>{row.notes}</p>}
              {row.escalation && <p><strong>Escalation</strong><br />{row.escalation}</p>}
              {row.acknowledgement && <p>Acknowledged by {row.acknowledgement.actorName} · {dateTime(row.acknowledgement.recordedAt)}<br />{row.acknowledgement.note}</p>}
            </td>
          </tr>)}</tbody>
        </table></div> : <p>No observations on this page.</p>}
        {data.pages > 1 && <nav aria-label="Observation pages" className="flex gap-4 text-blue-700">
          {page > 1 && <Link href={episodeLink(episode.id, page - 1)}>Newer observations</Link>}
          <span>Page {page} of {data.pages}</span>
          {page < data.pages && <Link href={episodeLink(episode.id, page + 1)}>Older observations</Link>}
        </nav>}
      </section>
    </>}
  </main>;
}

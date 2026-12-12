'use client';

import { dateTime, label } from '@/app/(dashboard)/operations/ui';
import Link from 'next/link';

export type Unit = { id: number; identifier: string; component: string; group: string; status: string; expiresAt: string; storage: string };
export type Event = { id: number; kind: string; actorName: string; recordedAt: string; details: string; requestId: number | null };
export type Run = (data: object, notice: string) => Promise<boolean>;
export const pkTime = (value: string) => value.length === 16 ? value + ':00+05:00' : value + '+05:00';
export const unitLabel = (row: Unit) => `${row.identifier} · ${label(row.component)} · ${row.group} · ${dateTime(row.expiresAt)}`;

export function Activity({ events, title = 'Activity', linkRequests = false }: { events: Event[]; title?: string; linkRequests?: boolean }) {
  return <section><h3 className="font-semibold">{title}</h3><ol className="space-y-2">{events.map(row => {
    const details = JSON.parse(row.details) as { notes?: string; result?: string; reportRef?: string; active?: boolean };
    return <li className="rounded border p-2" key={row.id}>
      <p className="font-medium">{label(row.kind)} · {row.actorName} · {dateTime(row.recordedAt)}</p>
      {linkRequests && row.requestId && <Link className="text-blue-700 underline" href={`/blood-bank?id=${row.requestId}`}>Transfusion request #{row.requestId}</Link>}
      {details.reportRef && <p>Report {details.reportRef}{details.result && ` · ${label(details.result)}`}</p>}
      {details.notes && <p className="whitespace-pre-wrap">{details.notes}</p>}
    </li>;
  })}</ol></section>;
}

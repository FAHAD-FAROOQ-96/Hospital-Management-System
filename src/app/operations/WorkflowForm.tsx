'use client';

import type { ReactNode } from 'react';
import { button, input } from './ui';

export const field = (data: FormData, name: string) => String(data.get(name) ?? '');
export const integer = (data: FormData, name: string) => Number(field(data, name));

export function Field({ name, title, type = 'text', value, optional, min }: {
  name: string; title: string; type?: string; value?: string | number; optional?: boolean; min?: number;
}) {
  return <label className="block text-sm">{title}<input className={input} name={name} type={type} defaultValue={value} min={min} required={!optional} /></label>;
}

export function Choice({ name, title, choices, value }: {
  name: string; title: string; choices: [string | number, string][]; value?: string | number;
}) {
  return <label className="block text-sm">{title}<select className={input} name={name} defaultValue={value} required>{choices.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>;
}

export function Narrative({ name, title, value, optional }: { name: string; title: string; value?: string | null; optional?: boolean }) {
  return <label className="block text-sm">{title}<textarea className={input} rows={3} name={name} defaultValue={value ?? ''} required={!optional} /></label>;
}

export function WorkflowForm({ children, title, busy, onSubmit }: {
  children?: ReactNode; title: string; busy: boolean; onSubmit: (data: FormData) => void;
}) {
  return <form className="space-y-2 rounded border border-slate-200 p-3" onSubmit={event => { event.preventDefault(); onSubmit(new FormData(event.currentTarget)); }}>
    {children}<button className={button} disabled={busy}>{title}</button>
  </form>;
}

export function WorkflowStatus({ message, error, loading }: { message: string; error: string; loading?: boolean }) {
  return <><p role="alert" className="text-red-700">{error}</p><p role="status">{message || (loading && !error ? 'Loading…' : '')}</p></>;
}

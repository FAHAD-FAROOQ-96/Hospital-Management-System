'use client';

import { useEffect, useState } from 'react';
import { hospitalTimeZone } from '@/modules/appointment/calendar';

export const input = 'block w-full rounded-lg border border-[#b8cbc1] bg-white px-3 py-2 text-gray-900 focus-visible:outline-2 focus-visible:outline-[#188266]';
export const panel = 'space-y-3 rounded-2xl border border-[#d6e3da] bg-white p-4 shadow-xs sm:p-5';
export const button = 'hms-primary';
export const label = (value: string) => value.replaceAll('_', ' ').toLowerCase().replace(/^./, char => char.toUpperCase());
export const dateTime = (value: string) => new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium', timeStyle: 'short', timeZone: hospitalTimeZone }).format(new Date(value));
export const pkInput = (value?: string) => value ? new Date(Date.parse(value) + 5 * 3600000).toISOString().slice(0, 16) : '';

export async function operationsJson<T>(path: string, data?: object): Promise<T> {
  const response = await fetch(path, data ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : {});
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Unable to complete the request.');
  return result;
}

export function useWorkspace<T>(path: string, query = '', initialData: T | null = null) {
  const [data, setData] = useState<T | null>(initialData);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [version, refresh] = useState(0);
  useEffect(() => {
    let active = true;
    operationsJson<T>(path + query).then(result => { if (active) setData(result); }).catch(error => { if (active) setError(error.message); });
    return () => { active = false; };
  }, [path, query, version]);
  async function run(payload: object, success: string) {
    setBusy(true); setError(''); setMessage('');
    try { await operationsJson(path, payload); refresh(current => current + 1); setMessage(success); return true; }
    catch (error) { setError(error instanceof Error ? error.message : 'Unable to save.'); return false; }
    finally { setBusy(false); }
  }
  function reload() {
    setError('');
    setMessage('');
    refresh(current => current + 1);
  }
  return { data, busy, message, error, run, reload };
}

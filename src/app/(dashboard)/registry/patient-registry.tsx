'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { hospitalDate } from '@/modules/appointment/calendar';

type Patient = { id: number; firstName: string | null; lastName: string | null; phone: string | null; gender: string | null; cnic?: string | null; dateOfBirth: string | null; location: string | null };
const blank: Patient = { id: 0, firstName: '', lastName: '', phone: '', gender: '', cnic: '', dateOfBirth: '', location: '' };
const fields = [
  ['firstName', 'First name', 'text', true], ['lastName', 'Last name', 'text', true],
  ['phone', 'Phone', 'tel', true], ['cnic', 'CNIC', 'text', false],
  ['dateOfBirth', 'Date of birth', 'date', false], ['location', 'Address or location', 'text', false],
] as const;

export default function PatientRegistry({ canReviewDuplicates, initialQuery, demo }: { canReviewDuplicates: boolean; initialQuery: string; demo: boolean }) {
  const [query, setQuery] = useState({ q: initialQuery, page: 1 });
  const [patients, setPatients] = useState<Patient[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [version, reload] = useState(0);
  const [selected, setSelected] = useState<Patient | null>(null);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/patient/registry?${new URLSearchParams({ q: query.q, page: String(query.page) })}`, { signal: controller.signal })
      .then(async response => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error);
        setPatients(body.patients);
        setHasMore(body.hasMore);
      }).catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [query, version]);

  async function edit(id: number) {
    setError('');
    setBusy(true);
    try {
      const response = await fetch(`/api/patient/registry?id=${id}`);
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
      setSelected(body);
    } catch (error) { setError(error instanceof Error ? error.message : 'Unable to open patient.'); }
    finally { setBusy(false); }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const form = Object.fromEntries(new FormData(event.currentTarget));
      const response = await fetch('/api/patient/registry', {
        method: selected?.id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, id: selected?.id || undefined }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
      setSelected(null);
      setFeedback(`Saved patient PAT-${String(body.id).padStart(5, '0')}.`);
      reload(value => value + 1);
    } catch (error) { setError(error instanceof Error ? error.message : 'Unable to save patient.'); }
    finally { setBusy(false); }
  }

  return <main className="hms-registry mx-auto max-w-5xl space-y-5 p-6 text-gray-900">
    <div className="hms-workspace-header flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">Patient registry</h1>
      {canReviewDuplicates && <Link href="/registry/duplicates" className="text-blue-700 underline">Review duplicate records</Link>}
      <button disabled={busy} className="hms-primary" type="button" onClick={() => { setSelected(blank); setError(''); }}>Register patient</button></div>
    {error && <p role="alert" className="rounded bg-red-50 p-3 text-red-900">{error}</p>}
    {feedback && <p role="status" className="rounded bg-green-50 p-3">{feedback}</p>}
    {selected && <form key={selected.id} onSubmit={save} className="space-y-3 rounded border bg-white p-4">
      <h2 className="font-semibold">{selected.id ? 'Edit patient' : 'Register patient'}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map(([name, label, type, required]) => <label className="block" key={name}>{label}
          <input className="block w-full rounded border p-2" name={name} type={type} required={required} max={type === 'date' ? hospitalDate() : undefined} defaultValue={type === 'date' ? selected[name]?.slice(0, 10) : selected[name] ?? ''} />
        </label>)}
        <label>Gender<select className="block w-full rounded border p-2" name="gender" required defaultValue={selected.gender?.toUpperCase() ?? ''}>
          <option value="">Choose gender</option><option value="FEMALE">Female</option><option value="MALE">Male</option><option value="OTHER">Other</option>
        </select></label>
      </div>
      <div className="flex gap-4"><button disabled={busy} className="rounded bg-blue-700 px-4 py-2 text-white" type="submit">Save patient</button><button disabled={busy} type="button" onClick={() => setSelected(null)}>Close</button></div>
    </form>}
    {demo && <p className="text-sm">Try searching for <Link className="hms-action" href="/registry?q=Demo">Demo</Link> or <Link className="hms-action" href="/registry?q=Zara">Zara</Link>.</p>}
    <form className="flex gap-2" onSubmit={event => { event.preventDefault(); setQuery({ q: String(new FormData(event.currentTarget).get('q')), page: 1 }); }}>
      <input className="min-w-0 flex-1 rounded-lg border bg-white p-2" name="q" defaultValue={initialQuery} aria-label="Name, patient number, phone, or CNIC" placeholder="Name, patient number, phone, or CNIC" />
      <button className="hms-primary" type="submit">Search</button>
    </form>
    <div className="hms-registry-table overflow-x-auto rounded-xl border bg-white"><table className="w-full text-left">
      <thead><tr className="bg-[#eaf2ec]"><th className="p-3">Patient number</th><th className="p-3">Name</th><th className="p-3">Phone</th><th className="p-3">Actions</th></tr></thead>
      <tbody>{patients.map(patient => <tr key={patient.id} className="border-t"><td className="p-3">PAT-{String(patient.id).padStart(5, '0')}</td><td className="p-3">{[patient.firstName, patient.lastName].filter(Boolean).join(' ') || 'Name needed'}</td><td className="p-3">{patient.phone || '—'}</td><td className="p-3"><div className="hms-record-actions"><button type="button" disabled={busy} onClick={() => void edit(patient.id)} className="hms-action">Edit</button><Link className="hms-action" href={`/appointments/new?patientId=${patient.id}`}>Book appointment</Link><Link className="hms-action" href={`/care?patientId=${patient.id}`}>Open care episode</Link>{canReviewDuplicates && <Link className="hms-action" href={`/operations/enrollment?patientId=${patient.id}`}>Enroll in portal</Link>}{canReviewDuplicates && <Link className="hms-action" href={`/registry/duplicates?source=${patient.id}`}>Check duplicates</Link>}</div></td></tr>)}</tbody>
    </table>{!patients.length && <p className="p-4">No patients found.</p>}</div>
    <div className="flex items-center gap-4"><button type="button" disabled={query.page === 1} className="hms-action" onClick={() => setQuery({ ...query, page: query.page - 1 })}>Previous</button><span>Page {query.page}</span><button type="button" disabled={!hasMore} className="hms-action" onClick={() => setQuery({ ...query, page: query.page + 1 })}>Next</button></div>
  </main>;
}

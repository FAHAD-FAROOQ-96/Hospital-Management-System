'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { careJson, careTime, input, panel, patientLabel, primary, statusLabel, type Board, type Patient } from './care-ui';

const tabs = [['emergency', 'Emergency queue'], ['inpatient', 'Inpatients'], ['icu', 'ICU board'], ['beds', 'Ward and bed board'], ['closed', 'Closed episodes']] as const;
type Tab = typeof tabs[number][0];

export default function CareBoard({ role, initialPatientId, view: tab }: { role: string; initialPatientId?: number; view: Tab }) {
  const router = useRouter();
  function selectTab(next: Tab) {
    const params = new URLSearchParams();
    if (next !== 'emergency') params.set('view', next);
    if (initialPatientId) params.set('patientId', String(initialPatientId));
    router.push('/care' + (params.size ? '?' + params.toString() : ''));
  }
  const [board, setBoard] = useState<Board | null>(null);
  const [patients, setPatients] = useState<Patient[] | null>(null);
  const [selected, setSelected] = useState<Patient | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [version, refresh] = useState(0);
  const manage = role === 'ADMIN' || role === 'SUPER_ADMIN';
  const canIntake = manage || role === 'RECEPTIONIST' || role === 'NURSE';
  const closed = tab === 'closed';

  useEffect(() => {
    let active = true;
    careJson<Board>(`/api/care${closed ? '?closed=1' : ''}`).then(data => { if (active) setBoard(data); })
      .catch(error => { if (active) setError(error.message); });
    return () => { active = false; };
  }, [closed, version]);

  useEffect(() => {
    if (!initialPatientId || !canIntake) return;
    let active = true;
    careJson<Patient[]>(`/api/care/patients?id=${initialPatientId}`).then(rows => { if (active) setSelected(rows[0] ?? null); })
      .catch(error => { if (active) setError(error.message); });
    return () => { active = false; };
  }, [initialPatientId, canIntake]);

  async function run(work: () => Promise<void>) {
    setBusy(true); setError('');
    try { await work(); } catch (error) { setError(error instanceof Error ? error.message : 'Unable to save care details.'); }
    finally { setBusy(false); }
  }

  function configure(event: FormEvent<HTMLFormElement>, transform: (form: FormData) => object) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = transform(new FormData(form));
    void run(async () => { await careJson('/api/care/beds', 'POST', data); form.reset(); refresh(value => value + 1); });
  }

  const stays = (board?.stays ?? []).filter(stay => closed ? !!stay && ['DISCHARGED', 'REFERRED', 'LEFT'].includes(stay.status)
    : tab === 'icu' ? stay.status === 'ADMITTED' && stay.occupancy?.bed.ward.kind === 'ICU'
      : tab === 'inpatient' ? (stay.status === 'ADMITTED' && stay.occupancy?.bed.ward.kind !== 'ICU') || stay.source === 'DIRECT' && stay.status === 'WAITING'
        : stay.source === 'EMERGENCY' && ['WAITING', 'TRIAGED', 'IN_TREATMENT'].includes(stay.status));
  const icuWards = board?.wards.filter(ward => ward.kind === 'ICU') ?? [];
  if (tab === 'emergency') stays.sort((a, b) => (a.priority ?? 6) - (b.priority ?? 6) || a.arrivedAt.localeCompare(b.arrivedAt));

  return <main className="mx-auto max-w-6xl space-y-5 p-6 text-gray-900">
    <header className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">Emergency and inpatient care</h1>
      {role === 'NURSE' && <Link href="/outpatient/vitals" className="text-blue-700 underline">Outpatient vitals queue</Link>}
      {role !== 'RECEPTIONIST' && <Link href="/theatre" className="text-blue-700 underline">Operating theatre</Link>}
      {(role === 'DOCTOR' || role === 'NURSE') && <Link href="/maternity" className="text-blue-700 underline">Maternity care</Link>}
      {(role === 'DOCTOR' || role === 'NURSE') && <Link href="/blood-bank" className="text-blue-700 underline">Blood bank</Link>}
      <button className="rounded border px-3 py-2" type="button" onClick={() => refresh(value => value + 1)}>Refresh</button>
    </header>
    <nav aria-label="Care views" className="hms-view-tabs">{tabs.map(([value, label]) => <button key={value} type="button" aria-pressed={tab === value} onClick={() => selectTab(value)}>{label}</button>)}</nav>
    {!board && !error && <p role="status">Loading the care board…</p>}
    {error && <p role="alert" className="rounded bg-red-50 p-3 text-red-900">{error}</p>}
    {tab === 'icu' && <section className={panel}><h2 className="font-semibold">ICU capacity</h2>
      {icuWards.length > 0 ? <ul className="space-y-1">{icuWards.map(ward => <li key={ward.id}><strong>{ward.name}</strong>
        {' · '}{ward.beds.filter(bed => bed.enabled && !bed.occupancy).length} available
        {' · '}{ward.beds.filter(bed => bed.occupancy).length} occupied
        {' · '}{ward.beds.filter(bed => !bed.enabled).length} out of service</li>)}</ul> : <p>No ICU wards configured.</p>}
      <button className="text-blue-700 underline" type="button" onClick={() => selectTab('beds')}>View ICU beds on the ward board</button>
    </section>}
    {canIntake && tab !== 'icu' && tab !== 'beds' && !closed && <section className={panel}>
      <div className="flex flex-wrap items-center justify-between"><h2 className="font-semibold">Open a care episode</h2>{role !== 'NURSE' && <Link href="/registry" className="text-blue-700 underline">Patient registry</Link>}</div>
      <form className="flex items-end gap-2" onSubmit={event => { event.preventDefault(); const q = String(new FormData(event.currentTarget).get('q')); void run(async () => setPatients(await careJson<Patient[]>(`/api/care/patients?q=${encodeURIComponent(q)}`))); }}>
        <label className="flex-1">Name, phone, or patient number<input name="q" required className={input} /></label><button className={primary} disabled={busy}>Find patient</button>
      </form>
      {patients?.length === 0 && <p>No matching patients.</p>}
      {patients?.map(patient => <button className="mr-3 text-blue-700 underline" key={patient.id} type="button" onClick={() => setSelected(patient)}>{patientLabel(patient)} · PAT-{patient.id}</button>)}
      {selected && <form className="space-y-3 rounded bg-blue-50 p-3" onSubmit={event => {
        event.preventDefault(); const form = new FormData(event.currentTarget);
        void run(async () => {
          const stay = await careJson<{ id: number }>('/api/care', 'POST', { patientId: selected.id, source: form.get('source'), doctorId: Number(form.get('doctorId')) || undefined, reason: form.get('reason') });
          router.push(`/care/${stay.id}`);
        });
      }}><p className="font-medium">{patientLabel(selected)} · PAT-{selected.id}</p><div className="grid gap-3 sm:grid-cols-2">
        <label>Arrival type<select name="source" className={input} defaultValue={tab === 'inpatient' ? 'DIRECT' : 'EMERGENCY'}><option value="EMERGENCY">Emergency presentation</option><option value="DIRECT">Direct admission request</option></select></label>
        <label>Attending doctor<select name="doctorId" className={input}><option value="">Assign after arrival</option>{board?.doctors.map(doctor => <option key={doctor.id} value={doctor.id}>{doctor.name ?? `Doctor ${doctor.id}`}</option>)}</select></label></div>
        <label>Reason for arrival<textarea className={input} name="reason" required maxLength={5000} /></label><button className={primary} disabled={busy}>Record arrival</button>
      </form>}
    </section>}
    {tab === 'beds' ? <div className="space-y-4">
      {manage && <form className={panel} onSubmit={event => configure(event, form => ({ action: 'ward', name: form.get('name'), kind: form.get('kind') }))}><h2 className="font-semibold">Add ward or treatment area</h2><div className="grid gap-3 sm:grid-cols-2"><label>Name<input name="name" className={input} required maxLength={100} /></label><label>Type<select name="kind" className={input}><option value="INPATIENT">Inpatient ward</option><option value="EMERGENCY">Emergency treatment area</option><option value="ICU">Intensive care unit (ICU)</option></select></label></div><button disabled={busy} className={primary}>Add ward</button></form>}
      {board?.wards.map(ward => <section className={panel} key={ward.id}><h2 className="font-semibold">{ward.name} · {ward.kind === 'ICU' ? 'ICU' : statusLabel(ward.kind)}</h2>
        <div className="grid gap-2 sm:grid-cols-3">{ward.beds.map(bed => <div key={bed.id} className={`rounded border p-3 ${bed.occupancy ? 'bg-amber-50' : bed.enabled ? 'bg-green-50' : 'bg-gray-100'}`}><strong>{bed.label}</strong><p>{bed.occupancy ? 'Occupied' : bed.enabled ? 'Available' : 'Out of service'}</p>
          {manage && !bed.occupancy && <button disabled={busy} type="button" className="text-blue-700 underline" onClick={() => void run(async () => { await careJson('/api/care/beds', 'POST', { action: 'availability', bedId: bed.id, enabled: !bed.enabled }); refresh(value => value + 1); })}>{bed.enabled ? 'Take out of service' : 'Make available'}</button>}
        </div>)}</div>
        {manage && <form className="flex items-end gap-2" onSubmit={event => configure(event, form => ({ action: 'bed', wardId: ward.id, label: form.get('label') }))}><label>Bed label<input className={input} name="label" required maxLength={40} /></label><button className={primary} disabled={busy}>Add bed</button></form>}
      </section>)}
      {!board?.wards.length && <p>No wards set up.</p>}
    </div> : <section className={panel}><h2 className="font-semibold">{tabs.find(([value]) => value === tab)?.[1]}</h2><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b"><th className="p-2">Patient</th><th className="p-2">Arrived</th><th className="p-2">Triage</th><th className="p-2">Status</th><th className="p-2">Bed</th><th className="p-2">Doctor</th></tr></thead><tbody>
      {stays.map(stay => <tr key={stay.id} className="border-b"><td className="p-2"><Link className="font-medium text-blue-700 underline" href={`/care/${stay.id}`}>{patientLabel(stay.patient)} · #{stay.id}</Link></td><td className="p-2">{careTime(stay.arrivedAt)}</td><td className="p-2">{stay.priority ?? '—'}</td><td className="p-2">{statusLabel(stay.status)}</td><td className="p-2">{stay.occupancy ? `${stay.occupancy.bed.ward.name} · ${stay.occupancy.bed.label}` : '—'}</td><td className="p-2">{stay.doctor?.name ?? 'Unassigned'}</td></tr>)}
    </tbody></table></div>{!stays.length && <p>{board ? 'No care episodes in this view.' : 'Loading care episodes…'}</p>}</section>}
  </main>;
}

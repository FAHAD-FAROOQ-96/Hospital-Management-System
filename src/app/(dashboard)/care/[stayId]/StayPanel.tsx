'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { careJson, careTime, input, panel, patientLabel, primary, statusLabel, type Board, type Stay } from '../care-ui';

const measurements = [
  ['temperature', 'Temperature (°C)'], ['pulse', 'Pulse (bpm)'], ['respiration', 'Respirations/min'],
  ['spo2', 'Oxygen saturation (%)'], ['systolic', 'Systolic BP (mmHg)'], ['diastolic', 'Diastolic BP (mmHg)'],
] as const;

const labels = { assign: 'Assign doctor', triage: 'Record triage', treat: 'Start emergency treatment', admit: 'Admit to ward', transfer: 'Transfer bed',
  'icu-admit': 'Admit to ICU', 'icu-transfer': 'Transfer ICU bed', 'icu-stepdown': 'Step down from ICU',
  observe: 'Record observations', handover: 'Record handover', discharge: 'Record discharge or referral', left: 'Record departure' } as const;
type Action = keyof typeof labels;

function eventDetails(raw: string | null) {
  if (!raw) return null;
  return JSON.parse(raw) as { priority?: number; observations?: Record<string, number>; from?: string | null; to?: string; disposition?: string; instructions?: string; fromDoctorId?: number; toDoctorId?: number; handoff?: string; icuEpisodeId?: number };
}

export default function StayPanel({ id, role }: { id: number; role: string }) {
  const [stay, setStay] = useState<Stay | null>(null);
  const [board, setBoard] = useState<Board | null>(null);
  const [action, setAction] = useState<Action | ''>('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [version, refresh] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([careJson<Stay>(`/api/care/${id}`), careJson<Board>('/api/care')]).then(([episode, board]) => { if (active) { setStay(episode); setBoard(board); } })
      .catch(error => { if (active) setError(error.message); });
    return () => { active = false; };
  }, [id, version]);

  const doctor = role === 'DOCTOR';
  const nurse = role === 'NURSE';
  const ops = role === 'ADMIN' || role === 'SUPER_ADMIN' || role === 'RECEPTIONIST';
  const canAct = !!stay && !stay.endedAt;
  const status = stay?.status;
  const inIcu = stay?.occupancy?.bed.ward.kind === 'ICU';
  const manager = role === 'ADMIN' || role === 'SUPER_ADMIN';
  const intensive = action === 'icu-admit' || action === 'icu-transfer' || action === 'icu-stepdown';
  const bedKind = action === 'icu-admit' || action === 'icu-transfer' ? 'ICU'
    : action === 'admit' || action === 'icu-stepdown' || action === 'transfer' && status === 'ADMITTED' ? 'INPATIENT' : 'EMERGENCY';
  const beds = board?.wards.filter(ward => ward.kind === bedKind).flatMap(ward => ward.beds.filter(bed => bed.enabled && !bed.occupancy).map(bed => ({ ...bed, ward: ward.name }))) ?? [];
  const chooseBed = intensive || action === 'treat' || action === 'admit' || action === 'transfer';
  const enterVitals = action === 'triage' || action === 'observe';
  const allowed: [Action, boolean][] = [
    ['assign', inIcu ? manager : ops || nurse], ['triage', (doctor || nurse) && stay?.source === 'EMERGENCY' && ['WAITING', 'TRIAGED', 'IN_TREATMENT'].includes(status ?? '')],
    ['treat', doctor && status === 'TRIAGED'], ['admit', doctor && (status === 'IN_TREATMENT' || stay?.source === 'DIRECT' && status === 'WAITING')],
    ['transfer', !inIcu && role !== 'RECEPTIONIST' && ['ADMITTED', 'IN_TREATMENT'].includes(status ?? '')],
    ['icu-admit', doctor && !inIcu && (status === 'ADMITTED' || status === 'IN_TREATMENT' || stay?.source === 'DIRECT' && status === 'WAITING')],
    ['icu-transfer', inIcu && (doctor || nurse)],
    ['icu-stepdown', inIcu && doctor],
    ['observe', (doctor || nurse) && ['TRIAGED', 'IN_TREATMENT', 'ADMITTED'].includes(status ?? '')],
    ['handover', (doctor || nurse) && ['TRIAGED', 'IN_TREATMENT', 'ADMITTED'].includes(status ?? '')],
    ['discharge', doctor && ['IN_TREATMENT', 'ADMITTED'].includes(status ?? '')],
    ['left', ['WAITING', 'TRIAGED', 'IN_TREATMENT'].includes(status ?? '')],
  ];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const data = {
      ...Object.fromEntries(form), action,
      ...(action === 'assign' ? { doctorId: Number(form.get('doctorId')) } : {}),
      ...(chooseBed ? { bedId: Number(form.get('bedId')) || undefined } : {}),
      ...(action === 'triage' ? { priority: Number(form.get('priority')) } : {}),
      ...(enterVitals ? { observations: Object.fromEntries(measurements.flatMap(([key]) => form.get(key) ? [[key, Number(form.get(key))]] : [])) } : {}),
    };
    setBusy(true); setError(''); setMessage('');
    try {
      await careJson(`/api/care/${id}`, 'PATCH', data);
      const [latest, wards] = await Promise.all([careJson<Stay>(`/api/care/${id}`), careJson<Board>('/api/care')]);
      setStay(latest); setBoard(wards); setAction(''); setMessage('Care record updated.');
    } catch (error) { setError(error instanceof Error ? error.message : 'Unable to update this episode.'); }
    finally { setBusy(false); }
  }

  return <main className="mx-auto max-w-4xl space-y-4 p-6 text-gray-900">
    <div className="flex justify-between"><Link href="/care" className="text-blue-700 underline">Emergency and inpatient care</Link><button type="button" className="rounded border px-3 py-1" onClick={() => refresh(value => value + 1)}>Refresh</button></div>
    {error && <p role="alert" className="rounded bg-red-50 p-3 text-red-900">{error}</p>}{message && <p role="status">{message}</p>}
    {stay && <>
      <header className={panel}><h1 className="text-2xl font-bold">{patientLabel(stay.patient)} · Episode #{stay.id}</h1><p>PAT-{stay.patient.id} · {statusLabel(stay.status)} · Arrived {careTime(stay.arrivedAt)}</p>
        <p>Attending doctor {stay.doctor?.name ?? 'unassigned'} · {stay.occupancy ? `${stay.occupancy.bed.ward.name} · ${stay.occupancy.bed.label}` : 'No bed assigned'}</p>{stay.arrivalReason && <p>{stay.arrivalReason}</p>}
        {doctor && <Link className="text-blue-700 underline" href={`/facilities/transfers?stayId=${id}`}>Facility transfers for this episode</Link>}
        {stay.endedAt && <p>Closed {careTime(stay.endedAt)}</p>}
        {role !== 'RECEPTIONIST' && ['DISCHARGED', 'REFERRED'].includes(stay.status) && <Link className="text-blue-700 underline" href={`/care/${id}/discharge`}>View discharge summary</Link>}
        {stay.admittedAt && <nav className="flex gap-3 text-blue-700 underline">
          {role !== 'RECEPTIONIST' && <Link href={`/care/${id}/medications`}>Medication chart</Link>}
          {(doctor || nurse) && (inIcu || stay.events?.some(event => event.kind === 'ICU_ADMIT')) && <Link href={`/care/${id}/icu`}>ICU monitoring chart</Link>}
          {(doctor || nurse) && <Link href={`/maternity?stayId=${id}`}>Maternity care</Link>}
          {(doctor || nurse) && <Link href={`/blood-bank?stayId=${id}`}>Transfusion requests</Link>}
          {role !== 'RECEPTIONIST' && <Link href={`/theatre?stayId=${id}`}>Theatre cases</Link>}
          {ops && <Link href={`/billing?stayId=${id}`}>Inpatient billing</Link>}
          {role === 'DOCTOR' && <Link href={`/radiology?stayId=${id}`}>Order imaging</Link>}
        </nav>}
      </header>
      {canAct && <section className={panel}><h2 className="font-semibold">Care actions</h2><div className="flex flex-wrap gap-2">{allowed.filter(([, enabled]) => enabled).map(([value]) => <button type="button" disabled={busy} aria-pressed={action === value} className={`rounded border px-3 py-1.5 text-sm ${action === value ? 'bg-blue-700 text-white' : ''}`} key={value} onClick={() => { setAction(value); setError(''); }}>{labels[value]}</button>)}</div>
        {action && allowed.some(([value, enabled]) => value === action && enabled) && <form key={action} onSubmit={submit} className="space-y-3 border-t pt-3">
          {action === 'assign' && <label>Attending doctor<select name="doctorId" defaultValue={stay.doctor?.id ?? ''} className={input} required><option value="">Choose a doctor</option>{board?.doctors.map(doctor => <option value={doctor.id} key={doctor.id}>{doctor.name ?? `Doctor ${doctor.id}`}</option>)}</select></label>}
          {action === 'triage' && <label>Clinician-assigned priority<select required name="priority" className={input}><option value="">Choose priority</option>{[1, 2, 3, 4, 5].map(priority => <option key={priority}>{priority}</option>)}</select></label>}
          {chooseBed && <label>{action === 'treat' ? 'Treatment bed (optional)' : 'Destination bed'}<select name="bedId" required={action !== 'treat'} className={input}><option value="">{beds.length ? 'Choose a bed' : 'No available beds'}</option>{beds.map(bed => <option value={bed.id} key={bed.id}>{bed.ward} · {bed.label}</option>)}</select></label>}
          {intensive && <label>Handoff and receiving team<textarea name="handoff" className={input} required maxLength={5000} /></label>}
          {enterVitals && <fieldset className="grid gap-3 sm:grid-cols-3"><legend className="font-medium">Measured observations</legend>{measurements.map(([name, label]) => <label key={name}>{label}<input type="number" name={name} min="0" max={name === 'spo2' || name === 'temperature' ? 100 : 1000} step={name === 'temperature' || name === 'spo2' ? '0.1' : '1'} className={input} /></label>)}</fieldset>}
          {action === 'discharge' && <><label>Disposition<select name="disposition" className={input}><option value="DISCHARGED">Discharged</option><option value="REFERRED">Referred to another facility</option></select></label><label>Instructions and follow-up<textarea name="instructions" className={input} required maxLength={5000} /></label></>}
          {action !== 'assign' && <label>{action === 'discharge' ? 'Discharge summary' : action === 'left' ? 'Departure details' : 'Clinical or operational note'}<textarea name="note" className={input} required maxLength={5000} /></label>}
          <button className={primary} disabled={busy || chooseBed && action !== 'treat' && !beds.length}>{labels[action]}</button>
        </form>}
      </section>}
      <section className={panel}><h2 className="font-semibold">Care timeline</h2><ol className="space-y-3">{[...(stay.events ?? [])].reverse().map(event => {
        const details = eventDetails(event.data);
        return <li key={event.id} className="border-t pt-3"><p className="font-medium">{statusLabel(event.kind)} · {event.actorName} · {careTime(event.createdAt)}</p>
          {event.note && <p className="whitespace-pre-wrap">{event.note}</p>}{details?.priority && <p>Priority {details.priority}</p>}
          {details?.to && <p>{details.from ? `${details.from} → ` : ''}{details.to}</p>}
          {details?.handoff && <p className="whitespace-pre-wrap"><strong>Handoff</strong> · {details.handoff}</p>}
          {details?.icuEpisodeId && (doctor || nurse) && <Link className="text-blue-700 underline" href={`/care/${id}/icu?episodeId=${details.icuEpisodeId}`}>ICU admission #{details.icuEpisodeId}</Link>}
          {details?.toDoctorId && <p>Doctor {board?.doctors.find(doctor => doctor.id === details.toDoctorId)?.name ?? `#${details.toDoctorId}`}</p>}
          {details?.disposition && <p>{statusLabel(details.disposition)}</p>}
          {details?.instructions && <p className="whitespace-pre-wrap">{details.instructions}</p>}
          {details?.observations && <p>{measurements.flatMap(([key, label]) => details.observations?.[key] !== undefined ? [`${label} ${details.observations[key]}`] : []).join(' · ')}</p>}
        </li>;
      })}</ol></section>
    </>}
  </main>;
}

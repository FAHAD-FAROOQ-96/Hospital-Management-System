'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { hospitalDate } from '@/modules/appointment/calendar';
import SlotPicker from './SlotPicker';

type Visit = { id: number; status: string; doctorId?: number | null; appointmentDate?: Date | string | null };
type Doctor = { id: number; name: string | null };

export default function AppointmentActions({ visit, doctors = [], doctorView = false, onUpdated }: {
  visit: Visit; doctors?: Doctor[]; doctorView?: boolean; onUpdated?: () => void;
}) {
  const router = useRouter();
  const [mode, setMode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [doctorId, setDoctorId] = useState(String(visit.doctorId ?? ''));
  const [date, setDate] = useState(visit.appointmentDate ? new Date(visit.appointmentDate).toISOString().slice(0, 10) : hospitalDate());
  const scheduledToday = !visit.appointmentDate || new Date(visit.appointmentDate).toISOString().slice(0, 10) === hospitalDate();

  const reminders = <Link href={`/appointments/${visit.id}/reminders`} className="text-sm font-medium text-blue-700 dark:text-blue-300">SMS reminders</Link>;
  if (doctorView ? visit.status !== 'CHECKED_IN' : visit.status !== 'SCHEDULED') return doctorView ? null : reminders;

  async function submit(action: string, form?: FormData) {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/appointments/${visit.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...Object.fromEntries(form ?? []), action, ...(action === 'reschedule' ? { doctorId: Number(doctorId) } : {}) }),
      });
      if (!response.ok) throw new Error((await response.json()).error);
      setMode('');
      if (onUpdated) onUpdated();
      else router.refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Unable to update the appointment.');
    } finally { setBusy(false); }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submit(mode, new FormData(event.currentTarget));
  }

  return <div className="space-y-2" onClick={event => event.stopPropagation()}>
    <div className="flex flex-wrap gap-3 text-sm font-medium text-blue-700 dark:text-blue-300">
      {doctorView ? <button type="button" disabled={busy} onClick={() => void submit('complete')}>Complete visit</button> : <>
        {scheduledToday && <button type="button" disabled={busy} onClick={() => void submit('check-in')}>Check in</button>}
        <button type="button" disabled={busy} onClick={() => setMode('reschedule')}>Reschedule</button>
        <button type="button" disabled={busy} onClick={() => setMode('cancel')}>Cancel appointment</button>
        <button type="button" disabled={busy} onClick={() => setMode('no-show')}>Mark no-show</button>
        {reminders}
      </>}
    </div>
    {mode && <form onSubmit={save} className="space-y-2 min-w-48">
      {mode === 'reschedule' ? <>
        <label className="block">Doctor<select required value={doctorId} onChange={event => setDoctorId(event.target.value)} className="block w-full rounded border p-1 bg-white text-gray-900">
          <option value="">Choose a doctor</option>{doctors.map(doctor => <option key={doctor.id} value={doctor.id}>{doctor.name ?? `Doctor ${doctor.id}`}</option>)}
        </select></label>
        <label className="block">Date<input name="appointmentDate" type="date" min={hospitalDate()} required value={date} onChange={event => setDate(event.target.value)} className="block w-full rounded border p-1 bg-white text-gray-900" /></label>
        <SlotPicker key={`${doctorId}:${date}`} doctorId={doctorId} date={date} appointmentId={visit.id} />
      </> : <label className="block">{mode === 'no-show' ? 'No-show reason' : 'Cancellation reason'}<input name="reason" required maxLength={500} className="block w-full rounded border p-1 bg-white text-gray-900" /></label>}
      <div className="flex gap-3"><button disabled={busy} className="font-semibold text-blue-700" type="submit">{mode === 'cancel' ? 'Confirm cancellation' : mode === 'no-show' ? 'Confirm no-show' : 'Save new time'}</button>
        <button disabled={busy} type="button" onClick={() => { setMode(''); setError(''); }}>Back</button></div>
    </form>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
  </div>;
}

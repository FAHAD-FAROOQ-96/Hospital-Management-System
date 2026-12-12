'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { timeLabel, timeMinute } from '@/modules/appointment/calendar';

const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const boundaries = Array.from({ length: 49 }, (_, index) => timeLabel(index * 30));
type Hours = { weekday: number; startMinute: number; endMinute: number };

export default function AvailabilityEditor({ doctors }: { doctors: { id: number; name: string | null }[] }) {
  const [doctorId, setDoctorId] = useState('');
  const [days, setDays] = useState<Hours[] | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!doctorId) return;
    const controller = new AbortController();
    fetch(`/api/doctor/availability?doctorId=${doctorId}`, { signal: controller.signal })
      .then(async response => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error);
        setDays(body);
      }).catch(error => { if (!controller.signal.aborted) setMessage(error.message); });
    return () => controller.abort();
  }, [doctorId]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const hours = weekdays.flatMap((_, weekday) => form.has(`open-${weekday}`) ? [{
      weekday, startMinute: timeMinute(String(form.get(`start-${weekday}`))), endMinute: timeMinute(String(form.get(`end-${weekday}`))),
    }] : []);
    setBusy(true);
    try {
      const response = await fetch('/api/doctor/availability', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ doctorId: Number(doctorId), days: hours }) });
      const result = await response.json();
      setMessage(response.ok ? 'Availability saved.' : result.error);
    } catch { setMessage('Unable to save availability.'); }
    finally { setBusy(false); }
  }

  return <main className="mx-auto max-w-3xl space-y-4 p-6 text-gray-900">
    <h1 className="text-2xl font-bold">Doctor availability</h1>
    <p className="text-sm text-gray-600">Set weekly hours in Pakistan time. Appointments use 30-minute slots.</p>
    <label className="block">Doctor<select disabled={busy} className="block w-full rounded border bg-white p-2" value={doctorId} onChange={event => { setDoctorId(event.target.value); setDays(null); setMessage(''); }}>
      <option value="">Choose a doctor</option>{doctors.map(doctor => <option key={doctor.id} value={doctor.id}>{doctor.name ?? `Doctor ${doctor.id}`}</option>)}
    </select></label>
    {days && <form key={doctorId} className="space-y-3 rounded border bg-white p-4" onSubmit={save}>
      {weekdays.map((name, weekday) => {
        const window = days.find(day => day.weekday === weekday);
        return <div key={name} className="grid grid-cols-3 items-center gap-3">
          <label><input className="mr-2" type="checkbox" name={`open-${weekday}`} defaultChecked={!!window} />{name}</label>
          <label>From<select className="ml-2 rounded border p-1" aria-label={`${name} start`} name={`start-${weekday}`} defaultValue={timeLabel(window?.startMinute ?? 540)}>{boundaries.slice(0, -1).map(time => <option key={time}>{time}</option>)}</select></label>
          <label>Until<select className="ml-2 rounded border p-1" aria-label={`${name} end`} name={`end-${weekday}`} defaultValue={timeLabel(window?.endMinute ?? 1020)}>{boundaries.slice(1).map(time => <option key={time}>{time}</option>)}</select></label>
        </div>;
      })}
      <button type="submit" disabled={busy} className="rounded bg-blue-700 px-4 py-2 text-white">Save availability</button>
    </form>}
    {message && <p role="status">{message}</p>}
  </main>;
}

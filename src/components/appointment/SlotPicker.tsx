'use client';

import { useEffect, useState } from 'react';

export default function SlotPicker({ doctorId, date, appointmentId }: { doctorId: string; date: string; appointmentId?: number }) {
  const [result, setResult] = useState<{ slots?: string[]; error?: string } | null>(null);
  useEffect(() => {
    if (!doctorId || !date) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ doctorId, date });
    if (appointmentId !== undefined) query.set('appointmentId', String(appointmentId));
    fetch(`/api/doctor/availability?${query}`, { signal: controller.signal })
      .then(async response => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error);
        setResult(body);
      })
      .catch(error => { if (!controller.signal.aborted) setResult({ error: error.message }); });
    return () => controller.abort();
  }, [doctorId, date, appointmentId]);

  const placeholder = !doctorId || !date ? 'Choose doctor and date' : !result ? 'Loading times…' : result.error || 'No available times';
  return <label className="block text-sm font-medium">Time (Pakistan time)
    <select name="appointmentTime" required defaultValue="" className="mt-1 w-full rounded border p-2 bg-white text-gray-900">
      <option value="">{result?.slots?.length ? 'Choose a time' : placeholder}</option>
      {result?.slots?.map(slot => <option key={slot}>{slot}</option>)}
    </select>
  </label>;
}

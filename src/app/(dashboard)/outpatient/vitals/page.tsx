import Link from 'next/link';
import { nursingQueue } from '@/lib/outpatient-clinical';
import { requireRole } from '@/lib/server-auth';

export default async function OutpatientVitalsQueue() {
  await requireRole('NURSE');
  const visits = await nursingQueue();
  return <main className="mx-auto max-w-4xl space-y-4 bg-slate-50 p-6 text-slate-900">
    <header className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">Outpatient vitals queue</h1><Link className="text-blue-700 underline" href="/care">Emergency and inpatient care</Link></header>
    {visits.length ? <ul className="divide-y rounded border bg-white">{visits.map(visit => <li key={visit.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
      <div><p className="font-medium">{visit.firstName} {visit.lastName}</p><p className="text-sm">Appointment #{visit.id}{visit.appointmentTime && ` · ${visit.appointmentTime}`}{visit.doctor?.name && ` · ${visit.doctor.name}`}</p></div>
      <Link className="text-blue-700 underline" href={`/outpatient/encounters/${visit.id}`}>Record vitals for appointment #{visit.id}</Link>
    </li>)}</ul> : <p>No checked-in patients are waiting in the outpatient queue.</p>}
  </main>;
}

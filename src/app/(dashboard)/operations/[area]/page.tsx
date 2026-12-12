import { notFound } from 'next/navigation';
import Link from 'next/link';
import { isManager, managers, staffRoles } from '@/lib/hospital-operations';
import { requireRole } from '@/lib/server-auth';
import Procurement from '../procurement';
import { Incidents, Reports, Roster, Enrollment } from '../staff-tools';

const titles = { procurement: 'Procurement and suppliers', roster: 'Staff roster', incidents: 'Incident reporting', reports: 'Management reports', enrollment: 'Patient portal enrollment' };

export default async function OperationsPage({ params, searchParams }: {
  params: Promise<{ area: string }>; searchParams: Promise<{ patientId?: string }>;
}) {
  const { area } = await params;
  if (!Object.hasOwn(titles, area)) notFound();
  const view = area as keyof typeof titles;
  const { user } = await requireRole(...(view === 'roster' || view === 'incidents' ? staffRoles : managers));
  const manage = isManager(user.role);
  const patientId = (await searchParams).patientId;
  return <main className="mx-auto max-w-6xl space-y-5 p-6 text-gray-900">
    <nav className="flex flex-wrap gap-4 text-blue-700" aria-label="Hospital operations">
      {Object.entries(titles).filter(([key]) => manage || ['roster', 'incidents'].includes(key)).map(([key, label]) =>
        <Link key={key} aria-current={key === view ? 'page' : undefined} className={key === view ? 'font-semibold underline' : 'hover:underline'} href={`/operations/${key}`}>{label}</Link>)}
    </nav>
    <h1 className="text-2xl font-bold">{titles[view]}</h1>
    {view === 'procurement' && <Procurement />}{view === 'roster' && <Roster manage={manage} />}{view === 'incidents' && <Incidents manage={manage} />}
    {view === 'reports' && <Reports />}{view === 'enrollment' && <Enrollment initialPatientId={patientId} />}
  </main>;
}

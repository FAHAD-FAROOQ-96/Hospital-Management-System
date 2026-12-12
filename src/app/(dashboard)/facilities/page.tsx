import Link from 'next/link';
import { requireRole } from '@/lib/server-auth';
import { staffRoles } from '@/lib/hospital-operations';
import { facilityPeers, localFacility } from '@/lib/facility-config';

export default async function FacilitiesPage() {
  const { user } = await requireRole(...staffRoles);
  const facility = localFacility();
  const peers = facilityPeers();
  return <main className="mx-auto max-w-4xl space-y-4 bg-white p-6 text-slate-900">
    <h1 className="text-2xl font-bold">Facilities</h1>
    <p>Current facility · {facility.name} ({facility.code})</p>
    <nav className="flex gap-4 text-blue-700 underline">
      <Link href="/">Home</Link>
      {user.role === 'DOCTOR' && <Link href="/facilities/transfers">Patient transfers</Link>}
      {['ADMIN', 'SUPER_ADMIN'].includes(user.role ?? '') && <Link href="/facilities/reports">Facility reports</Link>}
    </nav>
    <h2 className="font-semibold">Partner facilities</h2>
    {peers.length ? <ul className="space-y-2">{peers.map(({ code, name, url }) => <li key={code}>
      <a className="text-blue-700 underline" href={url} rel="noreferrer">{name} ({code})</a>
    </li>)}</ul> : process.env.HMS_DEMO_MODE === '1' ?
      <section className="hms-data-card"><h3 className="font-semibold">Demo Partner Hospital</h3><p>DEMO-PARTNER · Simulated transfer destination</p>
        {user.role === 'DOCTOR' && <Link href="/facilities/transfers" className="hms-action mt-2">View sample transfer</Link>}
      </section> : <p>No partner facilities configured.</p>}
    {peers.length > 0 && <p>Use the staff account issued by the facility you are opening.</p>}
  </main>;
}

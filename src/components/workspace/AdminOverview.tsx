import Link from 'next/link';
import prisma from '@/lib/dbConnect';
import { localFacility } from '@/lib/facility-config';
import { getAllTodayAppointments } from '@/modules/appointment/appointment.queries';

const departments = [
  { title: 'Patient services', links: [['Patient registry','/registry'], ['Appointments','/appointments'], ['Book appointment','/appointments/new'], ['Emergency and inpatient','/care'], ['Portal enrollment','/operations/enrollment']] },
  { title: 'Diagnostics and treatment', links: [['Laboratory queue','/laboratory/tests'], ['Radiology','/radiology'], ['External lab orders','/external-labs'], ['Operating theatre','/theatre'], ['Blood bank','/blood-bank?view=stock']] },
  { title: 'Finance and inventory', links: [['Billing','/billing'], ['Cashier reconciliation','/billing/cashier'], ['Payer claims','/billing/payers'], ['Pharmacy','/pharmacy'], ['Procurement','/operations/procurement'], ['Supply requests','/operations/requests']] },
  { title: 'Hospital operations', links: [['Facilities','/facilities'], ['Facility reporting','/facilities/reports'], ['Staff roster','/operations/roster'], ['Incidents','/operations/incidents'], ['Record access history','/operations/access-history'], ['Lab catalog linking','/operations/lab-catalog']] },
];

export default async function AdminOverview({ administrator }: { administrator: 'admin' | 'super-admin' }) {
  const [appointments, pending, occupied, staff] = await Promise.all([
    getAllTodayAppointments(),
    prisma.labTestRequest.count({ where: { status: { in: ['PENDING', 'SAMPLE_COLLECTED', 'IN_PROGRESS'] } } }),
    prisma.careOccupancy.count(),
    prisma.user.count({ where: { status: 'ACTIVE', role: { notIn: ['PATIENT', 'user'] } } }),
  ]);
  const date = new Intl.DateTimeFormat('en-PK', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'Asia/Karachi' }).format(new Date());
  const superAdmin = administrator === 'super-admin';
  return <div className="hms-overview">
    <section className="hms-overview-hero">
      <div>
        <p className="hms-kicker">{localFacility().name} · {date}</p>
        <h1>Hospital overview</h1>
        <div className="hms-overview-actions">
          <Link href="/operations/reports" className="hms-primary">Operations reports <span aria-hidden="true">↗</span></Link>
          <Link href={superAdmin ? '/super-admin/admins' : '/admin/users'} className="hms-tertiary">{superAdmin ? 'Manage admins' : 'Manage users'}</Link>
        </div>
      </div>
      <div className="hms-overview-photo" />
    </section>
    <section className="hms-metrics" aria-label="Hospital summary">
      {[['Today’s appointments', appointments.length, '/appointments'], ['Open lab orders', pending, '/laboratory/tests'],
        ['Occupied beds', occupied, '/care'], ['Active staff accounts', staff, '/operations/roster']].map(([label, value, href]) =>
        <Link key={label} href={String(href)} className="hms-metric"><span>{label}</span><strong>{value}</strong><span aria-hidden="true">↗</span></Link>)}
    </section>
    <section aria-labelledby="workspace-directory">
      <div className="hms-section-heading"><h2 id="workspace-directory">Workspaces</h2></div>
      <div className="hms-directory">
        {departments.map(group => <article className="hms-directory-card" key={group.title}>
          <h3>{group.title}</h3>
          {group.links.map(([title, href]) => <Link key={href} href={href}>{title}<span aria-hidden="true">↗</span></Link>)}
        </article>)}
        <article className="hms-directory-card">
          <h3>Configuration</h3>
          <Link href={`/${administrator}/doctor-availability`}>Doctor availability <span aria-hidden="true">↗</span></Link>
          <Link href="/laboratory/reports">Laboratory reports <span aria-hidden="true">↗</span></Link>
          {!superAdmin && <><Link href="/lab/tests">Laboratory templates <span aria-hidden="true">↗</span></Link><Link href="/admin/appointment-fees">Appointment fees <span aria-hidden="true">↗</span></Link><Link href="/admin/employees/new">Create employee <span aria-hidden="true">↗</span></Link></>}
        </article>
      </div>
    </section>
  </div>;
}

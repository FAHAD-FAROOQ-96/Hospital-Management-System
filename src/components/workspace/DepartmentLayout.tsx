import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import WorkspaceShell from './WorkspaceShell';
import { getSession } from '@/lib/server-auth';
import { localFacility } from '@/lib/facility-config';
import { workspacePath } from '@/lib/workspace-links';
import { bookingRoles, labStaffRoles, labReaderRoles } from '@/lib/record-access';
import { staffRoles, managers } from '@/lib/hospital-operations';
import { careRoles } from '@/lib/care';
import { maternityRoles } from '@/lib/maternity';
import { theatreRoles } from '@/lib/theatre';
import { bloodRoles } from '@/lib/blood-bank';
import { pharmacyRoles } from '@/lib/pharmacy';
import { imagingReaders } from '@/lib/radiology';

const sections: { title: string; links: [string, string, readonly string[]][] }[] = [
  { title: 'Patient services', links: [
    ['Appointments', '/appointments', bookingRoles],
    ['Book appointment', '/appointments/new', bookingRoles],
    ['Patient registry', '/registry', bookingRoles],
    ['Care and beds', '/care', careRoles],
    ['Outpatient vitals', '/outpatient/vitals', ['NURSE']],
    ['Maternity', '/maternity', maternityRoles],
    ['Operating theatre', '/theatre', theatreRoles],
  ] },
  { title: 'Diagnostics', links: [
    ['Laboratory queue', '/laboratory/tests', labStaffRoles],
    ['Critical results', '/lab/critical', labReaderRoles],
    ['External lab orders', '/external-labs', labStaffRoles],
    ['Radiology', '/radiology', imagingReaders],
    ['Blood bank', '/blood-bank', bloodRoles],
  ] },
  { title: 'Operations', links: [
    ['Billing', '/billing', bookingRoles],
    ['Cashier reconciliation', '/billing/cashier', bookingRoles],
    ['Pharmacy', '/pharmacy', pharmacyRoles],
    ['Pharmacy batches', '/pharmacy/batches', pharmacyRoles],
    ['Facilities', '/facilities', staffRoles],
    ['Patient transfers', '/facilities/transfers', ['DOCTOR']],
    ['Staff roster', '/operations/roster', staffRoles],
    ['Incidents', '/operations/incidents', staffRoles],
    ['Management reports', '/operations/reports', managers],
    ['Portal enrollment', '/operations/enrollment', managers],
  ] },
];

export default async function DepartmentLayout({ children }: { children: ReactNode }) {
  const session = await getSession();
  if (!session?.user) redirect('/login');
  const { user } = session;
  const home = workspacePath(user.role);
  const groups = [
    { title: 'Workspace', links: [{ title: 'My workspace', href: home }] },
    ...sections.map(section => ({
      title: section.title,
      links: section.links.filter(([, href, roles]) => href !== home && roles.includes(user.role || '')).map(([title, href]) => ({ title, href })),
    })).filter(group => group.links.length),
  ];
  return <WorkspaceShell title="Hospital workspace" name={user.name} facility={localFacility().name} groups={groups} compact>
    {children}
  </WorkspaceShell>;
}

import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import WorkspaceShell, { type NavItem } from './WorkspaceShell';
import { getSession } from '@/lib/server-auth';
import { localFacility } from '@/lib/facility-config';
import { workspacePath } from '@/lib/workspace-links';
import { bookingRoles, labStaffRoles, labReaderRoles } from '@/lib/record-access';
import { staffRoles, managers } from '@/lib/hospital-operations';
import { careRoles } from '@/lib/care';
import { maternityRoles } from '@/lib/maternity';
import { theatreRoles } from '@/lib/theatre';
import { bloodRoles, bloodStockRoles } from '@/lib/blood-bank';
import { pharmacyRoles } from '@/lib/pharmacy';
import { imagingReaders } from '@/lib/radiology';

type MenuItem = Omit<NavItem, 'children'> & { roles?: readonly string[]; children?: MenuItem[] };
const menu: MenuItem[] = [
  { title: 'Patient services', children: [
    { title: 'Appointments', children: [
      { title: 'All appointments', href: '/appointments', roles: bookingRoles },
      { title: 'Reception schedule', href: '/reception/appointments', roles: ['RECEPTIONIST'] },
      { title: 'My appointments', href: '/doctor/appointments', roles: ['DOCTOR'] },
      { title: 'Book appointment', href: '/appointments/new', roles: bookingRoles },
      { title: 'Schedule settings', children: [
        { title: 'Doctor availability', href: '/admin/doctor-availability', roles: ['ADMIN'] },
        { title: 'Doctor availability', href: '/super-admin/doctor-availability', roles: ['SUPER_ADMIN'] },
        { title: 'Appointment fees', href: '/admin/appointment-fees', roles: ['ADMIN'] },
      ] },
    ] },
    { title: 'Patient records', children: [
      { title: 'Patient registry', href: '/registry', roles: bookingRoles },
      { title: 'Duplicate review', href: '/registry/duplicates', roles: managers },
      { title: 'Portal enrollment', href: '/operations/enrollment', roles: managers },
      { title: 'Outpatient vitals', href: '/outpatient/vitals', roles: ['NURSE'] },
    ] },
    { title: 'Care and beds', children: [
      { title: 'Emergency queue', href: '/care', roles: careRoles },
      { title: 'Inpatients', href: '/care?view=inpatient', roles: careRoles },
      { title: 'ICU board', href: '/care?view=icu', roles: careRoles },
      { title: 'Ward and bed board', href: '/care?view=beds', roles: careRoles },
      { title: 'Closed episodes', href: '/care?view=closed', roles: careRoles },
    ] },
    { title: 'Operating theatre', href: '/theatre', roles: theatreRoles },
    { title: 'Maternity', href: '/maternity', roles: maternityRoles },
    { title: 'New prescription', href: '/prescriptions/new', roles: ['DOCTOR'] },
  ] },
  { title: 'Diagnostics', children: [
    { title: 'Laboratory', children: [
      { title: 'Laboratory queue', href: '/laboratory/tests', roles: labStaffRoles, also: ['/lab/requests', '/lab-tests'] },
      { title: 'My lab results', href: '/doctor/lab-results', roles: ['DOCTOR'], also: ['/lab/requests'] },
      { title: 'Critical results', href: '/lab/critical', roles: labReaderRoles },
      { title: 'External lab orders', href: '/external-labs', roles: labStaffRoles },
      { title: 'Laboratory reports', href: '/laboratory/reports', roles: labStaffRoles },
      { title: 'Catalog setup', children: [
        { title: 'Laboratory templates', href: '/lab/tests', roles: managers },
        { title: 'Lab catalog linking', href: '/operations/lab-catalog', roles: managers },
      ] },
    ] },
    { title: 'Radiology and imaging', href: '/radiology', roles: imagingReaders },
    { title: 'Blood bank', children: [
      { title: 'Transfusion requests', href: '/blood-bank', roles: bloodRoles },
      { title: 'Donors and inventory', href: '/blood-bank?view=stock', roles: bloodStockRoles },
      { title: 'Closed requests', href: '/blood-bank?history=1', roles: bloodRoles },
    ] },
  ] },
  { title: 'Finance and stock', children: [
    { title: 'Billing', children: [
      { title: 'Invoices and payments', href: '/billing', roles: bookingRoles },
      { title: 'Cashier reconciliation', href: '/billing/cashier', roles: bookingRoles },
      { title: 'Insurance and corporate', href: '/billing/payers', roles: bookingRoles },
    ] },
    { title: 'Pharmacy', children: [
      { title: 'Dispensing and stock', href: '/pharmacy', roles: pharmacyRoles },
      { title: 'Batches and expiry', href: '/pharmacy/batches', roles: pharmacyRoles },
    ] },
    { title: 'Procurement', children: [
      { title: 'Suppliers and orders', href: '/operations/procurement', roles: managers },
      { title: 'Supply requests', href: '/operations/requests', roles: managers },
      { title: 'Inventory catalogs', children: [
        { title: 'Medicine inventory', href: '/admin/inventory/medicines', roles: ['ADMIN'] },
        { title: 'Test inventory', href: '/admin/inventory/tests', roles: ['ADMIN'] },
        { title: 'Medicine requests', href: '/admin/medicine-requests', roles: ['ADMIN'] },
        { title: 'Test requests', href: '/admin/test-requests', roles: ['ADMIN'] },
      ] },
    ] },
  ] },
  { title: 'Hospital operations', children: [
    { title: 'Facilities', children: [
      { title: 'Facility directory', href: '/facilities', roles: staffRoles },
      { title: 'Patient transfers', href: '/facilities/transfers', roles: ['DOCTOR'] },
      { title: 'Facility reporting', href: '/facilities/reports', roles: managers },
    ] },
    { title: 'Staff roster', href: '/operations/roster', roles: staffRoles },
    { title: 'Incident reporting', href: '/operations/incidents', roles: staffRoles },
    { title: 'Management reports', href: '/operations/reports', roles: managers },
    { title: 'Record access history', href: '/operations/access-history', roles: managers },
  ] },
  { title: 'Administration', children: [
    { title: 'User accounts', children: [
      { title: 'Manage administrators', href: '/super-admin/admins', roles: ['SUPER_ADMIN'] },
      { title: 'Create administrator', href: '/super-admin/admins/new', roles: ['SUPER_ADMIN'] },
      { title: 'Manage users', href: '/admin/users', roles: ['ADMIN'] },
      { title: 'Create employee', href: '/admin/employees/new', roles: ['ADMIN'] },
    ] },
  ] },
];

function visibleItems(items: MenuItem[], role: string): NavItem[] {
  return items.flatMap(({ roles, children, ...item }) => {
    if (roles && !roles.includes(role)) return [];
    if (!children) return [item];
    const visible = visibleItems(children, role);
    return visible.length ? [{ ...item, children: visible }] : [];
  });
}

export default async function DepartmentLayout({ children }: { children: ReactNode }) {
  const session = await getSession();
  if (!session?.user) redirect('/login');
  const { user } = session;
  const role = user.role ?? '';
  if (role === 'PATIENT') return children;
  if (!staffRoles.some(allowed => allowed === role)) redirect('/unauthorized');
  const home = workspacePath(role);
  const items = visibleItems(menu, role);
  if (home.endsWith('/dashboard')) items.unshift({ title: 'Overview', href: home });
  return <WorkspaceShell name={user.name} facility={localFacility().name} items={items}>
    {children}
  </WorkspaceShell>;
}

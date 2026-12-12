import { requireRole } from '@/lib/server-auth';
import LogoutButton from '@/components/LogoutButton';
import PatientPortal from './PatientPortal';
import Brand from '@/components/workspace/Brand';

export default async function PortalPage() {
  await requireRole('PATIENT', 'user');
  return <main className="hms-patient-portal">
    <header className="flex items-center justify-between gap-3"><Brand /><LogoutButton className="hms-signout" /></header>
    <div className="hms-workspace-header"><h1 className="font-semibold">Patient portal</h1><p>Your appointments, released records and billing.</p></div>
    <PatientPortal demo={process.env.HMS_DEMO_MODE === '1'} />
  </main>;
}

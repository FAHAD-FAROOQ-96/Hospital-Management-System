import { requireRole } from '@/lib/server-auth';
import LogoutButton from '@/components/LogoutButton';
import PatientPortal from './PatientPortal';

export default async function PortalPage() {
  await requireRole('PATIENT', 'user');
  return <main className="mx-auto max-w-5xl space-y-4 p-6 text-gray-900"><header className="flex items-center justify-between"><h1 className="text-2xl font-bold">Patient portal</h1><LogoutButton /></header><PatientPortal /></main>;
}

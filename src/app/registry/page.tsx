import { requireRole } from '@/lib/server-auth';
import { bookingRoles } from '@/lib/record-access';
import PatientRegistry from './patient-registry';

export default async function RegistryPage() {
  await requireRole(...bookingRoles);
  return <PatientRegistry />;
}

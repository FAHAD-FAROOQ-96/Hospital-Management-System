import { requireRole } from '@/lib/server-auth';
import { bookingRoles } from '@/lib/record-access';
import { isManager } from '@/lib/hospital-operations';
import PatientRegistry from './patient-registry';

export default async function RegistryPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { user } = await requireRole(...bookingRoles);
  return <PatientRegistry demo={process.env.HMS_DEMO_MODE === '1'} canReviewDuplicates={isManager(user.role)} initialQuery={(await searchParams).q?.slice(0, 120) ?? ''} />;
}

import OutpatientPanel from '@/components/OutpatientPanel';
import { requireRole } from '@/lib/server-auth';
import { pharmacyRoles } from '@/lib/pharmacy';

export default async function PharmacyPage({ searchParams }: { searchParams: Promise<{ appointmentId?: string }> }) {
  const { user } = await requireRole(...pharmacyRoles);
  const id = Number((await searchParams).appointmentId);
  return <OutpatientPanel mode="pharmacy" initialId={Number.isSafeInteger(id) && id > 0 ? id : undefined} canPrice={user.role !== 'PHARMACIST'} />;
}

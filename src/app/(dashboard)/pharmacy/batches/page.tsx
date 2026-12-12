import { requireRole } from '@/lib/server-auth';
import { pharmacyRoles } from '@/lib/pharmacy';
import BatchDesk from './BatchDesk';

export default async function BatchPage({ searchParams }: { searchParams: Promise<{ medicineId?: string; q?: string }> }) {
  await requireRole(...pharmacyRoles);
  const { medicineId, q } = await searchParams;
  return <BatchDesk key={medicineId ?? q ?? ''} medicineId={medicineId} term={q} />;
}

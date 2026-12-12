import { requireRole } from '@/lib/server-auth';
import { maternityRoles } from '@/lib/maternity';
import MaternityDesk from './MaternityDesk';

export default async function MaternityPage({ searchParams }: { searchParams: Promise<{ id?: string; appointmentId?: string; stayId?: string; history?: string }> }) {
  const { user } = await requireRole(...maternityRoles);
  const filters = await searchParams;
  return <MaternityDesk key={JSON.stringify(filters)} doctor={user.role === 'DOCTOR'} filters={filters} />;
}

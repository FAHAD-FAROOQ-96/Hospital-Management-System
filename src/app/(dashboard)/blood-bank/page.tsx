import { requireRole } from '@/lib/server-auth';
import { bloodRoles, bloodStockRoles } from '@/lib/blood-bank';
import BloodBankDesk from './BloodBankDesk';

export default async function BloodBankPage({ searchParams }: {
  searchParams: Promise<{ id?: string; appointmentId?: string; stayId?: string; unitId?: string; view?: string; history?: string; q?: string }>;
}) {
  const { user } = await requireRole(...bloodRoles);
  const filters = await searchParams;
  return <BloodBankDesk key={JSON.stringify(filters)} filters={filters} role={user.role ?? ''}
    canReadStock={bloodStockRoles.some(role => role === user.role)} />;
}

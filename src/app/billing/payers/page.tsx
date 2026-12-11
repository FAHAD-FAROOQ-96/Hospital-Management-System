import { requireRole } from '@/lib/server-auth';
import { billingRoles } from '@/lib/billing';
import PayerDesk from './PayerDesk';

export default async function PayersPage({ searchParams }: { searchParams: Promise<{ invoiceId?: string; patientId?: string }> }) {
  const { user } = await requireRole(...billingRoles);
  const query = await searchParams;
  return <PayerDesk key={`${query.invoiceId ?? ''}:${query.patientId ?? ''}`} manager={user.role !== 'RECEPTIONIST'} invoiceId={query.invoiceId} patientId={query.patientId} />;
}

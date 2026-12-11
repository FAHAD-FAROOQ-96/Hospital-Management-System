import OutpatientPanel from '@/components/OutpatientPanel';
import { requireRole } from '@/lib/server-auth';
import { billingRoles } from '@/lib/billing';

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ appointmentId?: string }> }) {
  await requireRole(...billingRoles);
  const id = Number((await searchParams).appointmentId);
  return <OutpatientPanel mode="billing" initialId={Number.isSafeInteger(id) && id > 0 ? id : undefined} />;
}

import OutpatientPanel from '@/components/OutpatientPanel';
import { requireRole } from '@/lib/server-auth';
import { billingRoles } from '@/lib/billing';

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ appointmentId?: string; stayId?: string; kind?: string }> }) {
  const { user } = await requireRole(...billingRoles);
  const query = await searchParams;
  const inpatient = query.stayId !== undefined || query.kind === 'inpatient';
  const id = Number(inpatient ? query.stayId : query.appointmentId);
  return <OutpatientPanel key={`${inpatient}:${id}`} mode="billing" inpatient={inpatient} canAdjust={user.role !== 'RECEPTIONIST'} initialId={Number.isSafeInteger(id) && id > 0 ? id : undefined} />;
}

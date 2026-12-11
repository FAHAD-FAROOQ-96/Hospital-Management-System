import { requireRole } from '@/lib/server-auth';
import { imagingReaders } from '@/lib/radiology';
import RadiologyDesk from './RadiologyDesk';

export default async function RadiologyPage({ searchParams }: { searchParams: Promise<{ id?: string; appointmentId?: string; stayId?: string }> }) {
  const { user } = await requireRole(...imagingReaders);
  const query = await searchParams;
  return <RadiologyDesk key={`${query.id ?? ''}:${query.appointmentId ?? ''}:${query.stayId ?? ''}`} role={user.role ?? ''} orderId={query.id} visitId={query.appointmentId} stayId={query.stayId} />;
}

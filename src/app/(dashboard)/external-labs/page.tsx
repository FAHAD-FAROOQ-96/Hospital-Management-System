import { requireRole } from '@/lib/server-auth';
import { labStaffRoles } from '@/lib/record-access';
import ExternalLabDesk from './ExternalLabDesk';

export default async function ExternalLabsPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { user } = await requireRole(...labStaffRoles);
  const requestId = (await searchParams).id;
  return <ExternalLabDesk key={requestId ?? 'queue'} requestId={requestId} manager={user.role !== 'LAB_TECHNICIAN'} />;
}

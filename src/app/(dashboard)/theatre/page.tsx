import { requireRole } from '@/lib/server-auth';
import { theatreRoles } from '@/lib/theatre';
import TheatreDesk from './TheatreDesk';

export default async function TheatrePage({ searchParams }: { searchParams: Promise<{ id?: string; appointmentId?: string; stayId?: string; history?: string }> }) {
  const { user } = await requireRole(...theatreRoles);
  const query = await searchParams;
  return <TheatreDesk key={JSON.stringify(query)} actorId={user.id} role={user.role ?? ''} filters={query} />;
}

import { requireRole } from '@/lib/server-auth';
import { careRoles } from '@/lib/care';
import CareBoard from './CareBoard';

export default async function CarePage({ searchParams }: { searchParams: Promise<{ patientId?: string; view?: string }> }) {
  const { user } = await requireRole(...careRoles);
  const query = await searchParams;
  const id = Number(query.patientId);
  return <CareBoard role={user.role ?? ''} initialPatientId={Number.isSafeInteger(id) && id > 0 ? id : undefined} initialIcu={query.view === 'icu'} />;
}

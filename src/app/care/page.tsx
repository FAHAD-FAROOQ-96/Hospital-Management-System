import { requireRole } from '@/lib/server-auth';
import { careRoles } from '@/lib/care';
import CareBoard from './CareBoard';

export default async function CarePage({ searchParams }: { searchParams: Promise<{ patientId?: string }> }) {
  const { user } = await requireRole(...careRoles);
  const id = Number((await searchParams).patientId);
  return <CareBoard role={user.role ?? ''} initialPatientId={Number.isSafeInteger(id) && id > 0 ? id : undefined} />;
}

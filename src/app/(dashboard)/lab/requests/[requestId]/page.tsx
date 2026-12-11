import { getResultFormData } from '@/lib/actions/lab-result.actions';
import { ResultForm } from './result-form';
import { notFound, redirect } from 'next/navigation';
import { requireRole } from '@/lib/server-auth';
import { labReaderRoles } from '@/lib/record-access';

export default async function LabRequestResultPage({ params }: { params: Promise<{ requestId: string }> }) {
  const { requestId } = await params;
  const id = Number(requestId);
  if (!Number.isSafeInteger(id) || id < 1) notFound();
  const { user } = await requireRole(...labReaderRoles);
  if (user.role === 'DOCTOR') redirect(`/lab/requests/${id}/report`);
  const data = await getResultFormData(id);
  if (data.status === 'COMPLETED') redirect(`/lab/requests/${id}/report`);
  return <ResultForm initialData={data} />;
}

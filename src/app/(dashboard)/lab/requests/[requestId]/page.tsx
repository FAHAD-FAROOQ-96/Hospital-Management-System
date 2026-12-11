import { getResultFormData } from '@/lib/actions/lab-result.actions';
import { ResultForm } from './result-form';
import { notFound, redirect } from 'next/navigation';
import { requireRole } from '@/lib/server-auth';
import Link from 'next/link';
import prisma from '@/lib/dbConnect';
import { labReaderRoles } from '@/lib/record-access';

export default async function LabRequestResultPage({ params }: { params: Promise<{ requestId: string }> }) {
  const { requestId } = await params;
  const id = Number(requestId);
  if (!Number.isSafeInteger(id) || id < 1) notFound();
  const { user } = await requireRole(...labReaderRoles);
  if (user.role === 'DOCTOR') redirect(`/lab/requests/${id}/report`);
  const data = await getResultFormData(id);
  if (data.status === 'COMPLETED') redirect(`/lab/requests/${id}/report`);
  const referral = await prisma.externalLabOrder.findUnique({ where: { labTestRequestId: id }, select: { status: true } });
  if (referral && referral.status !== 'CANCELLED') redirect(`/external-labs?id=${id}`);
  return <><Link className="m-4 inline-block text-blue-700 underline" href={`/external-labs?id=${id}`}>Manage external referral</Link><ResultForm initialData={data} /></>;
}

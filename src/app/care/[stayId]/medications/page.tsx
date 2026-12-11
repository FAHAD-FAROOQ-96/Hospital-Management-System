import { notFound } from 'next/navigation';
import { requireRole } from '@/lib/server-auth';
import { marReaders } from '@/lib/inpatient-medication';
import { doctorScope } from '@/lib/care';
import prisma from '@/lib/dbConnect';
import MedicationChart from './MedicationChart';

export default async function MedicationPage({ params }: { params: Promise<{ stayId: string }> }) {
  const { user } = await requireRole(...marReaders);
  const id = Number((await params).stayId);
  if (!Number.isSafeInteger(id) || id < 1) notFound();
  if (!await prisma.careStay.findUnique({ where: { id, AND: [doctorScope(user)], admittedAt: { not: null } }, select: { id: true } })) notFound();
  return <MedicationChart id={id} role={user.role ?? ''} />;
}

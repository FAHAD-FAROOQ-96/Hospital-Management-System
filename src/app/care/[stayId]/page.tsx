import { notFound } from 'next/navigation';
import { requireRole } from '@/lib/server-auth';
import { careRoles, doctorScope } from '@/lib/care';
import prisma from '@/lib/dbConnect';
import StayPanel from './StayPanel';

export default async function StayPage({ params }: { params: Promise<{ stayId: string }> }) {
  const { user } = await requireRole(...careRoles);
  const id = Number((await params).stayId);
  if (!Number.isSafeInteger(id) || id < 1) notFound();
  if (!await prisma.careStay.findUnique({ where: { id, AND: [doctorScope(user)] }, select: { id: true } })) notFound();
  return <StayPanel id={id} role={user.role ?? ''} />;
}

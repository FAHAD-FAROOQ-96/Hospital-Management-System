import { requireAdminOrSuperAdmin } from '@/lib/server-auth';
import prisma from '@/lib/dbConnect';
import AvailabilityEditor from './availability-editor';

export default async function DoctorAvailabilityPage() {
  await requireAdminOrSuperAdmin();
  const doctors = await prisma.doctor.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } });
  return <AvailabilityEditor doctors={doctors} />;
}

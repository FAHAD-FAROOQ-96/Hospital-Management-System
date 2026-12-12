import { notFound } from 'next/navigation';
import { requireRole } from '@/lib/server-auth';
import { bookingRoles } from '@/lib/record-access';
import ReminderDesk from './ReminderDesk';

export default async function AppointmentRemindersPage({ params }: { params: Promise<{ appointmentId: string }> }) {
  await requireRole(...bookingRoles);
  const id = Number((await params).appointmentId);
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) notFound();
  return <ReminderDesk id={id} />;
}

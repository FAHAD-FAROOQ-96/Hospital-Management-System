import { requireRole } from '@/lib/server-auth';
import { billingRoles } from '@/lib/billing';
import { businessDate, readCashier } from '@/lib/cashier';
import { hospitalDate } from '@/modules/appointment/calendar';
import CashierDesk from './CashierDesk';

export default async function CashierPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const { user } = await requireRole(...billingRoles);
  const requested = businessDate.safeParse((await searchParams).date);
  const date = requested.success ? requested.data : hospitalDate();
  return <CashierDesk key={date} initialData={await readCashier(user, date)} />;
}

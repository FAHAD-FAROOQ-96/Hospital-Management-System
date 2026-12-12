import AdminOverview from '@/components/workspace/AdminOverview';
import { requireAdmin } from '@/lib/server-auth';

export default async function Dashboard() {
  await requireAdmin();
  return <AdminOverview administrator="admin" />;
}

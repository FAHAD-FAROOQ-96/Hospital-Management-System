import AdminOverview from '@/components/workspace/AdminOverview';
import { requireSuperAdmin } from '@/lib/server-auth';

export default async function Dashboard() {
  await requireSuperAdmin();
  return <AdminOverview administrator="super-admin" />;
}

import { requireRole } from '@/lib/server-auth';
import { reporterRoles } from '@/lib/facility-reports';
import FacilityReports from './FacilityReports';

export default async function FacilityReportsPage() {
  await requireRole(...reporterRoles);
  return <FacilityReports />;
}

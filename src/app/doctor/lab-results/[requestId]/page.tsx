import LabReportPage from '@/app/(dashboard)/lab/requests/[requestId]/report/page';
import { assertPermission } from '@/lib/server-auth';
import { P } from '@/lib/permissions';

export default async function DoctorLabReportPage({
  params,
}: {
  params: Promise<{ requestId: string }>;
}) {
  await assertPermission(P.laboratory.read);

  return <LabReportPage params={params} />;
}

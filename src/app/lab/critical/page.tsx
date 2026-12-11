import Link from 'next/link';
import { requireRole } from '@/lib/server-auth';
import { labReaderRoles } from '@/lib/record-access';
import { criticalQueue } from '@/lib/lab-report-safety';

export default async function CriticalQueuePage() {
  const { user } = await requireRole(...labReaderRoles);
  const queue = await criticalQueue(user);
  return <main className="mx-auto max-w-4xl space-y-4 bg-white p-6 text-slate-900">
    <h1 className="text-2xl font-bold">Critical results awaiting acknowledgement</h1>
    <Link className="text-blue-700 underline" href={user.role === 'DOCTOR' ? '/doctor/lab-results' : '/laboratory/tests'}>Back to lab results</Link>
    {queue.length ? <ul className="divide-y">{queue.map(row => <li className="py-3" key={row.id}>
      <Link className="font-medium text-blue-700 underline" href={`/lab/requests/${row.requestId}/report`}>{row.request.testName} · Report v{row.version}</Link>
      <p>{row.request.patient.firstName} {row.request.patient.lastName} · Order #{row.requestId}</p>
    </li>)}</ul> : <p>No outstanding critical results.</p>}
  </main>;
}

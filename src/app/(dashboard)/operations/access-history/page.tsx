import Link from 'next/link';
import { requireAdminOrSuperAdmin } from '@/lib/server-auth';
import prisma from '@/lib/dbConnect';

export default async function AccessHistory() {
  await requireAdminOrSuperAdmin();
  const rows = await prisma.recordAccessEvent.findMany({ take: 100, orderBy: { id: 'desc' } });
  const accounts = await prisma.user.findMany({
    where: { id: { in: [...new Set(rows.map(row => row.actorId))] } }, select: { id: true, name: true },
  });
  const names = new Map(accounts.map(account => [account.id, account.name]));
  const format = new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Karachi' });
  return <main className="mx-auto max-w-5xl space-y-4 p-6">
    <Link href="/operations/reports" className="text-blue-700 underline">Operations reports</Link>
    <h1 className="text-2xl font-semibold">Record access history</h1>
    <p className="text-sm">Most recent 100 recorded reads · Pakistan time</p>
    <div className="overflow-x-auto"><table className="w-full border text-left">
      <thead><tr>{['Time', 'Account', 'Role', 'Record', 'Record number'].map(label => <th key={label} className="border p-2">{label}</th>)}</tr></thead>
      <tbody>{rows.map(row => <tr key={row.id}>
        <td className="border p-2">{format.format(row.createdAt)}</td><td className="border p-2">{names.get(row.actorId) ?? row.actorId}</td>
        <td className="border p-2">{row.actorRole}</td><td className="border p-2">{row.recordType.replaceAll('_', ' ').toLowerCase()}</td>
        <td className="border p-2">{row.recordId}</td></tr>)}</tbody>
    </table></div>
    {!rows.length && <p>No access events have been recorded.</p>}
  </main>;
}

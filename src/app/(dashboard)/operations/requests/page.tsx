import Link from 'next/link';
import prisma from '@/lib/dbConnect';
import { requireAdminOrSuperAdmin } from '@/lib/server-auth';
import SupplyRequestDecision from '@/components/SupplyRequestDecision';

export default async function SupplyRequests() {
  await requireAdminOrSuperAdmin();
  const history = { orderBy: { id: 'desc' as const }, select: { id: true, actorName: true, note: true, status: true } };
  const [medicines, tests] = await Promise.all([
    prisma.medicineRequest.findMany({ take: 50, orderBy: { id: 'desc' }, include: { events: history } }),
    prisma.testRequest.findMany({ take: 50, orderBy: { id: 'desc' }, include: { events: history } }),
  ]);
  return <main className="mx-auto max-w-5xl space-y-4 bg-slate-50 p-6 text-slate-900">
    <Link href="/operations/reports" className="text-blue-700 underline">Operations reports</Link>
    <h1 className="text-2xl font-semibold">Supply requests</h1>
    <div className="grid gap-4 lg:grid-cols-2">
      {[{ title: 'Medicines', kind: 'medicine' as const, rows: medicines }, { title: 'Tests', kind: 'test' as const, rows: tests }].map(({ title, kind, rows }) =>
        <section key={kind} className="space-y-3 rounded border bg-white p-4">
          <h2 className="font-semibold">{title}</h2>
          {!rows.length && <p>No requests.</p>}
          {rows.map(row => <article className="space-y-2 border-t pt-2" key={row.id}>
            <h3>{'medicineName' in row ? row.medicineName : row.testName} · {row.status}</h3>
            <p className="text-sm">Request #{row.id} · Appointment #{row.appointmentId}</p>
            <SupplyRequestDecision id={row.id} kind={kind} status={row.status} />
            {row.events.map(event => <p key={event.id} className="text-sm">{event.status} · {event.actorName} · {event.note}</p>)}
          </article>)}
        </section>)}
    </div>
  </main>;
}

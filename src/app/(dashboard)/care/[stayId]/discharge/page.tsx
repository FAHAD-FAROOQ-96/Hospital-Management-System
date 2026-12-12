import { notFound } from 'next/navigation';
import Link from 'next/link';
import { requireRole } from '@/lib/server-auth';
import { careManagers, doctorScope } from '@/lib/care';
import prisma from '@/lib/dbConnect';
import PrintButton from '@/components/PrintButton';
import { careTime, patientLabel, statusLabel } from '../../care-ui';

export default async function DischargePage({ params }: { params: Promise<{ stayId: string }> }) {
  const { user } = await requireRole(...careManagers, 'DOCTOR', 'NURSE');
  const id = Number((await params).stayId);
  if (!Number.isSafeInteger(id) || id < 1) notFound();
  const stay = await prisma.careStay.findUnique({ where: { id, AND: [doctorScope(user)], status: { in: ['DISCHARGED', 'REFERRED'] } }, include: {
    patient: { select: { id: true, firstName: true, lastName: true } },
    events: { where: { kind: 'DISCHARGE' }, orderBy: { id: 'desc' }, take: 1 },
  } });
  const event = stay?.events[0];
  if (!stay || !event || !stay.endedAt) notFound();
  const details = event.data ? JSON.parse(event.data) as { instructions?: string; from?: string } : {};
  return <main className="mx-auto my-6 max-w-2xl space-y-5 rounded border bg-white p-6 text-gray-900 print:my-0 print:border-0">
    <Link href={`/care/${id}`} className="text-blue-700 underline print:hidden">Care episode #{id}</Link>
    <header className="border-b pb-3"><h1 className="text-2xl font-bold">Discharge summary</h1><p>{patientLabel(stay.patient)} · PAT-{stay.patient.id} · Episode #{id}</p><p>{statusLabel(stay.status)} · {careTime(stay.endedAt.toISOString())}</p></header>
    <dl><dt>Arrived</dt><dd>{careTime(stay.arrivedAt.toISOString())}</dd>{stay.admittedAt && <><dt>Admitted</dt><dd>{careTime(stay.admittedAt.toISOString())}</dd></>}{details.from && <><dt>Final bed</dt><dd>{details.from}</dd></>}</dl>
    <section><h2 className="font-semibold">Clinical summary</h2><p className="whitespace-pre-wrap">{event.note}</p></section>
    <section><h2 className="font-semibold">Instructions and follow-up</h2><p className="whitespace-pre-wrap">{details.instructions}</p></section>
    <p>Recorded by {event.actorName}</p><PrintButton label="Print discharge summary" />
  </main>;
}

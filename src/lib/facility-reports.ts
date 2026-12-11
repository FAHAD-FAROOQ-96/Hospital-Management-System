import { z } from 'zod';
import prisma from '@/lib/dbConnect';
import { hospitalDate } from '@/modules/appointment/calendar';
import { facilityCode, facilityPeers, localFacility } from '@/lib/facility-config';
import { openPacket, sealPacket } from '@/lib/facility-packets';
import { OutpatientError } from '@/lib/outpatient-errors';

export const reporterRoles = ['ADMIN', 'SUPER_ADMIN'] as const;
const dates = z.object({ from: z.iso.date(), to: z.iso.date() });
const metric = z.int().nonnegative();
const metrics = z.object({
  appointments: metric, admissions: metric, discharges: metric, issuedInvoices: metric,
  netCollectionsMinor: z.int(), sent: metric, received: metric, declined: metric,
}).strict();
const snapshot = dates.extend({ generatedAt: z.iso.datetime(), metrics }).strict();
export const facilityReportChange = z.discriminatedUnion('action', [
  dates.extend({ action: z.literal('export'), target: facilityCode }),
  z.object({ action: z.literal('import'), packet: z.string().trim().min(1).max(5000) }),
]);

function bounds(input: { from: string; to: string }) {
  const parsed = dates.safeParse(input);
  if (!parsed.success) throw new OutpatientError('Enter valid report dates.', 400);
  const { from, to } = parsed.data;
  const start = new Date(from + 'T00:00:00+05:00');
  const end = new Date(Date.parse(to + 'T00:00:00+05:00') + 86400000);
  if (end <= start || end.getTime() - start.getTime() > 366 * 86400000) throw new OutpatientError('Choose a reporting period of up to one year.', 400);
  return { from, to, start, end };
}
async function calculate(from: string, to: string) {
  const { start, end } = bounds({ from, to });
  const date = { gte: start, lt: end };
  const dayStart = new Date(from + 'T00:00:00.000Z');
  const dayEnd = new Date(Date.parse(to + 'T00:00:00.000Z') + 86400000);
  const [appointments, admissions, discharges, issuedInvoices, payments, refunds, sent, received, declined] = await prisma.$transaction([
    prisma.appointment.count({ where: { OR: [{ appointmentDate: { gte: dayStart, lt: dayEnd } }, { appointmentDate: null, createdAt: date }] } }),
    prisma.careStay.count({ where: { admittedAt: date } }),
    prisma.careStay.count({ where: { endedAt: date, status: { in: ['DISCHARGED', 'REFERRED'] } } }),
    prisma.invoice.count({ where: { createdAt: date } }),
    prisma.invoicePayment.aggregate({ where: { createdAt: date }, _sum: { amountMinor: true } }),
    prisma.invoiceRefund.aggregate({ where: { createdAt: date }, _sum: { amountMinor: true } }),
    prisma.facilityOutbound.count({ where: { completedAt: date } }),
    prisma.facilityInbound.count({ where: { acceptedAt: date } }),
    prisma.facilityOutbound.count({ where: { cancelledAt: date } }),
  ]);
  return { from, to, generatedAt: new Date().toISOString(), metrics: {
    appointments, admissions, discharges, issuedInvoices, netCollectionsMinor: (payments._sum.amountMinor ?? 0) - (refunds._sum.amountMinor ?? 0), sent, received, declined,
  } };
}

export async function facilityReport(from = hospitalDate(), to = from) {
  bounds({ from, to });
  const facility = localFacility();
  const peers = facilityPeers().map(({ code, name }) => ({ code, name }));
  const [local, other] = await Promise.all([calculate(from, to),
    prisma.facilityReportSnapshot.findMany({ where: { from, to, source: { in: peers.map(row => row.code) } }, orderBy: { source: 'asc' } })]);
  return { facility, peers, rows: [{ source: facility.code, name: facility.name, generatedAt: local.generatedAt, metrics: local.metrics },
    ...other.map(row => ({ source: row.source, name: peers.find(peer => peer.code === row.source)?.name ?? row.source,
      generatedAt: row.generatedAt.toISOString(), metrics: metrics.parse(JSON.parse(row.metrics)) }))] };
}

export async function exchangeFacilityReport(userId: string, input: z.infer<typeof facilityReportChange>) {
  if (input.action === 'export') {
    const report = await calculate(input.from, input.to);
    return { packet: sealPacket('report', input.target, report) };
  }
  const { source, payload } = openPacket(input.packet, 'report', snapshot);
  bounds(payload);
  const generatedAt = new Date(payload.generatedAt);
  return prisma.$transaction(async tx => {
    const where = { source_from_to: { source, from: payload.from, to: payload.to } };
    const prior = await tx.facilityReportSnapshot.findUnique({ where });
    if (prior && generatedAt <= prior.generatedAt) return { source, from: prior.from, to: prior.to };
    const data = { generatedAt, metrics: JSON.stringify(payload.metrics), importedBy: userId };
    await tx.facilityReportSnapshot.upsert({ where, update: data, create: { source, from: payload.from, to: payload.to, ...data } });
    return { source, from: payload.from, to: payload.to };
  });
}

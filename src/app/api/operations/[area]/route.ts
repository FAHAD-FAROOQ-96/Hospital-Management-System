import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/dbConnect';
import { authorizeRoleApi } from '@/lib/server-auth';
import { outpatientErrorResponse, OutpatientError } from '@/lib/outpatient-errors';
import { activeStaff, changeProcurement, changeRoster, incidentChange, isManager, managers, procurementChange, rosterChange, staffRoles } from '@/lib/hospital-operations';
import { hospitalDate } from '@/modules/appointment/calendar';

type Params = { params: Promise<{ area: string }> };
const areas = ['procurement', 'roster', 'incidents', 'reports'];
const day = 86_400_000;
const invalid = () => NextResponse.json({ error: 'Check the required fields and try again.' }, { status: 400 });
const missing = () => NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });

function dateBounds(query: URLSearchParams) {
  const today = hospitalDate();
  const from = query.get('from') ?? today;
  const to = query.get('to') ?? from;
  if (!z.iso.date().safeParse(from).success || !z.iso.date().safeParse(to).success) return null;
  const start = new Date(`${from}T00:00:00+05:00`);
  const end = new Date(Date.parse(`${to}T00:00:00+05:00`) + day);
  if (end <= start || end.getTime() - start.getTime() > 366 * day) return null;
  return { from, to, start, end };
}

export async function GET(request: Request, { params }: Params) {
  const { area } = await params;
  if (!areas.includes(area)) return missing();
  const { denied, user } = await authorizeRoleApi(...(['procurement', 'reports'].includes(area) ? managers : staffRoles));
  if (denied) return denied;
  const query = new URL(request.url).searchParams;
  if (area === 'procurement') {
    const [suppliers, medicines, orders] = await Promise.all([
      prisma.supplier.findMany({ orderBy: { name: 'asc' } }),
      prisma.medicine.findMany({ where: { deletedAt: null, status: { not: 'DISCONTINUED' } }, select: { id: true, medicineName: true, strength: true }, orderBy: { medicineName: 'asc' } }),
      prisma.purchaseOrder.findMany({ where: query.get('history') === '1' ? { status: { notIn: ['ORDERED', 'PARTIAL'] } } : { status: { in: ['ORDERED', 'PARTIAL'] } }, orderBy: { id: 'desc' }, take: 100,
        include: { supplier: true, receipts: { orderBy: { id: 'desc' }, include: { lines: true } }, lines: { include: { medicine: { select: { medicineName: true, strength: true } }, receipts: { select: { quantity: true } } } } } }),
    ]);
    return NextResponse.json({ suppliers, medicines, orders });
  }
  if (area === 'incidents') {
    return NextResponse.json(await prisma.incident.findMany({ where: isManager(user.role) ? undefined : { reporterId: user.id }, include: { reviews: { orderBy: { id: 'asc' } } }, orderBy: { id: 'desc' }, take: 100 }));
  }
  const bounds = dateBounds(query);
  if (!bounds) return invalid();
  const range = { gte: bounds.start, lt: bounds.end };
  if (area === 'roster') {
    const manage = isManager(user.role);
    const [staff, shifts] = await Promise.all([
      manage ? prisma.user.findMany({ where: activeStaff(), select: { id: true, name: true, role: true }, orderBy: { name: 'asc' } }) : [],
      prisma.rosterShift.findMany({ where: { startsAt: { lt: bounds.end }, endsAt: { gt: bounds.start }, ...(manage ? {} : { userId: user.id }) },
        include: { user: { select: { name: true, role: true } } }, orderBy: [{ startsAt: 'asc' }, { id: 'asc' }] }),
    ]);
    return NextResponse.json({ staff, shifts });
  }
  const dateStart = new Date(`${bounds.from}T00:00:00Z`);
  const dateEnd = new Date(Date.parse(`${bounds.to}T00:00:00Z`) + day);
  const [appointments, lab, dispensed, invoices, payments, beds, occupied, emergency, admissions, discharges, incidentCounts, receipts, credits, refunds] = await prisma.$transaction([
    prisma.appointment.groupBy({ by: ['status'], orderBy: { status: 'asc' }, where: { OR: [{ appointmentDate: { gte: dateStart, lt: dateEnd } }, { appointmentDate: null, createdAt: range }] }, _count: true }),
    prisma.labTestRequest.count({ where: { status: 'COMPLETED', completedAt: range } }),
    prisma.stockMovement.groupBy({ by: ['kind'], orderBy: { kind: 'asc' }, where: { kind: { in: ['DISPENSE', 'RETURN', 'INPATIENT_ADMINISTRATION'] }, createdAt: range }, _sum: { quantityDelta: true } }),
    prisma.invoice.aggregate({ where: { createdAt: range }, _sum: { totalMinor: true }, _count: true }),
    prisma.invoicePayment.groupBy({ by: ['method'], orderBy: { method: 'asc' }, where: { createdAt: range }, _sum: { amountMinor: true }, _count: true }),
    prisma.careBed.count({ where: { enabled: true } }), prisma.careOccupancy.count(),
    prisma.careStay.count({ where: { source: 'EMERGENCY', arrivedAt: range } }),
    prisma.careStay.count({ where: { admittedAt: range } }), prisma.careStay.count({ where: { status: { in: ['DISCHARGED', 'REFERRED'] }, endedAt: range } }),
    prisma.incident.groupBy({ by: ['status'], orderBy: { status: 'asc' }, where: { createdAt: range }, _count: true }),
    prisma.purchaseReceiptLine.findMany({ where: { receipt: { createdAt: range } }, select: { quantity: true, line: { select: { unitCostMinor: true } } } }),
    prisma.invoiceCredit.aggregate({ where: { createdAt: range }, _sum: { amountMinor: true } }),
    prisma.invoiceRefund.findMany({ where: { createdAt: range }, select: { amountMinor: true, payment: { select: { method: true } } } }),
  ]);
  const refundedByMethod = [...new Set(refunds.map(row => row.payment.method))].map(method => ({ method,
    amountMinor: refunds.filter(row => row.payment.method === method).reduce((sum, row) => sum + row.amountMinor, 0) }));
  return NextResponse.json({ appointments, lab, dispensed, invoices, payments, beds, occupied, emergency, admissions, discharges, incidentCounts,
    creditMinor: credits._sum.amountMinor ?? 0, refundedByMethod,
    procurementMinor: receipts.reduce((sum, row) => sum + row.quantity * row.line.unitCostMinor, 0) });
}

export async function POST(request: Request, { params }: Params) {
  const { area } = await params;
  if (!['procurement', 'roster', 'incidents'].includes(area)) return missing();
  const { denied, user } = await authorizeRoleApi(...(area === 'incidents' ? staffRoles : managers));
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  try {
    if (area === 'procurement') {
      const input = procurementChange.safeParse(body);
      return input.success ? NextResponse.json(await changeProcurement(user.id, input.data)) : invalid();
    }
    if (area === 'roster') {
      const input = rosterChange.safeParse(body);
      return input.success ? NextResponse.json(await changeRoster(user.id, input.data)) : invalid();
    }
    const input = incidentChange.safeParse(body);
    if (!input.success) return invalid();
    if (input.data.action === 'report') {
      const { title, category, severity, location, details } = input.data;
      return NextResponse.json(await prisma.incident.create({ data: { title, category, severity, location, details, reporterId: user.id, reporterName: user.name } }), { status: 201 });
    }
    if (!isManager(user.role)) throw new OutpatientError('Incident review requires an administrator.', 403);
    const review = input.data;
    return NextResponse.json(await prisma.$transaction(async tx => {
      if (!await tx.incident.findUnique({ where: { id: review.id }, select: { id: true } })) throw new OutpatientError('Incident not found.', 404);
      return tx.incident.update({ where: { id: review.id }, data: { status: review.status, reviews: { create: { status: review.status, note: review.note, actorId: user.id, actorName: user.name } } } });
    }));
  } catch (error) { return outpatientErrorResponse(error); }
}

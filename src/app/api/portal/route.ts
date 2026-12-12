import { createHash, randomBytes } from 'node:crypto';
import { recordRead } from '@/lib/record-audit';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { activePatient } from '@/modules/patient/canonical-patient';
import prisma from '@/lib/dbConnect';
import { authorizeRoleApi } from '@/lib/server-auth';
import { managers, positiveId } from '@/lib/hospital-operations';
import { OutpatientError, outpatientErrorResponse } from '@/lib/outpatient-errors';
import { patientInvoiceScope } from '@/lib/billing';
import { invoiceTotals } from '@/lib/billing-balances';

const allowed = ['PATIENT', 'user'] as const;
const privateResponse = { headers: { 'Cache-Control': 'private, no-store' } };
const hash = (code: string) => createHash('sha256').update(code).digest('hex');
const change = z.discriminatedUnion('action', [
  z.object({ action: z.literal('issue'), patientId: positiveId, email: z.email().transform(value => value.toLowerCase()) }),
  z.object({ action: z.literal('disable'), patientId: positiveId }),
  z.object({ action: z.literal('claim'), code: z.string().trim().regex(/^[A-Za-z0-9_-]{32}$/) }),
]);

export async function GET() {
  const { denied, user } = await authorizeRoleApi(...allowed);
  if (denied) return denied;
  return prisma.$transaction(tx => readPortal(tx, user));
}

async function readPortal(tx: Prisma.TransactionClient, actor: { id: string; role?: string | null }) {
  const userId = actor.id;
  const linked = await tx.patientPortalLink.findUnique({ where: { userId, enabled: true, patient: activePatient }, select: {
    patient: { select: {
      id: true, firstName: true, lastName: true,
      appointments: { take: 50, orderBy: [{ appointmentDate: 'desc' }, { id: 'desc' }], select: { id: true, appointmentType: true, appointmentDate: true, appointmentTime: true, status: true, doctor: { select: { name: true } } } },
      prescriptions: { take: 25, orderBy: { id: 'desc' }, select: { id: true, createdAt: true, advice: true, followUp: true,
        medicines: { select: { dosage: true, frequency: true, duration: true, instructions: true, medicine: { select: { medicineName: true, strength: true } } } } } },
      labTestRequests: { take: 50, where: { status: 'COMPLETED' }, orderBy: { id: 'desc' }, select: { id: true, testName: true, completedAt: true, resultNotes: true, textResult: true, releasedReport: true,
        reportRevisions: { orderBy: { version: 'desc' }, take: 1, select: { snapshot: true, version: true, publishedAt: true } },
        result: { select: { parameters: { select: { parameterName: true, resultValue: true, unit: true, referenceRange: true } } } },
        results: { select: { value: true, parameter: { select: { name: true, unit: true, referenceRange: true } } } } } },
      careStays: { take: 25, where: { status: { in: ['DISCHARGED', 'REFERRED'] } }, orderBy: { id: 'desc' }, select: { id: true, endedAt: true, status: true,
        events: { where: { kind: 'DISCHARGE' }, take: 1, orderBy: { id: 'desc' }, select: { note: true, data: true } } } },
    } },
  } });
  if (!linked) return NextResponse.json({ patient: null }, privateResponse);
  await recordRead(actor, 'PORTAL', linked.patient.id, tx);
  const [invoices, imaging] = await Promise.all([
    tx.invoice.findMany({ where: patientInvoiceScope(userId), take: 50, orderBy: { id: 'desc' }, select: {
    id: true, totalMinor: true, careStayId: true, lines: { select: { credits: { select: { amountMinor: true } } } }, payments: { select: { id: true, amountMinor: true, refunds: { select: { id: true, amountMinor: true } } } },
    payerClaim: { select: { status: true, approvedMinor: true, payments: { select: { amountMinor: true } } } },
    } }),
    tx.imagingOrder.findMany({ where: { status: 'RELEASED', OR: [
      { appointment: { patientId: linked.patient.id } }, { careStay: { patientId: linked.patient.id } },
    ] }, take: 50, orderBy: { id: 'desc' }, select: { id: true, study: true, modality: true, findings: true, impression: true, releasedAt: true, releasedByName: true } }),
  ]);
  const { labTestRequests, careStays, ...patient } = linked.patient;
  return NextResponse.json({ patient, imaging, invoices: invoices.map(({ lines, payerClaim, ...invoice }) => ({ ...invoice, totals: invoiceTotals({ ...invoice, lines, payerClaim }) })), labs: labTestRequests.map(lab => {
    const revision = lab.reportRevisions[0];
    if (revision) {
      const snapshot = JSON.parse(revision.snapshot) as { name: string; rows: unknown[]; textResult: string | null; notes: string | null };
      return { id: lab.id, name: snapshot.name, completedAt: revision.publishedAt, notes: [snapshot.textResult, snapshot.notes].filter(Boolean).join('\n\n'),
        rows: snapshot.rows, version: revision.version };
    }
    const snapshot = lab.releasedReport ? JSON.parse(lab.releasedReport) as { name: string; rows: unknown[] } : null;
    const rows = snapshot?.rows ?? (lab.results.length ? lab.results.map(row => ({ parameterName: row.parameter.name, unit: row.parameter.unit, referenceRange: row.parameter.referenceRange, value: row.value })) :
      lab.result?.parameters.map(row => ({ parameterName: row.parameterName, unit: row.unit, referenceRange: row.referenceRange, value: String(row.resultValue) })) ?? []);
    return { id: lab.id, name: snapshot?.name ?? lab.testName, completedAt: lab.completedAt, notes: lab.textResult || lab.resultNotes, rows };
  }), discharges: careStays.flatMap(stay => stay.events.map(event => ({ id: stay.id, endedAt: stay.endedAt, summary: event.note,
    instructions: event.data ? (JSON.parse(event.data) as { instructions?: string }).instructions : null }))) }, privateResponse);
}

export async function POST(request: Request) {
  const input = change.safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: 'Enter valid portal enrollment details.' }, { status: 400 });
  const selected = input.data;
  const { denied, user } = await authorizeRoleApi(...(selected.action === 'claim' ? allowed : managers));
  if (denied) return denied;
  try {
    return NextResponse.json(await prisma.$transaction(async tx => {
      if (selected.action === 'claim') {
        const grant = await tx.patientPortalInvite.findUnique({ where: { tokenHash: hash(selected.code) } });
        if (!grant || grant.userId !== user.id || grant.expiresAt <= new Date() ||
            !await tx.patient.findUnique({ where: { id: grant.patientId, ...activePatient }, select: { id: true } })) throw new OutpatientError('This enrollment code is invalid or has expired.', 400);
        const priorUser = await tx.patientPortalLink.findUnique({ where: { userId: user.id } });
        const priorPatient = await tx.patientPortalLink.findUnique({ where: { patientId: grant.patientId } });
        if ((priorUser && priorUser.patientId !== grant.patientId) || (priorPatient && priorPatient.userId !== user.id)) throw new OutpatientError('The account is already linked. Contact the hospital.');
        await tx.patientPortalLink.upsert({ where: { patientId: grant.patientId }, create: { patientId: grant.patientId, userId: user.id }, update: { enabled: true, linkedAt: new Date() } });
        await tx.user.updateMany({ where: { id: user.id, role: 'user' }, data: { role: 'PATIENT' } });
        await tx.patientPortalInvite.delete({ where: { patientId: grant.patientId } });
        return { linked: true };
      }
      if (!await tx.patient.findUnique({ where: { id: selected.patientId, ...activePatient }, select: { id: true } })) throw new OutpatientError('Patient not found.', 404);
      if (selected.action === 'disable') {
        await tx.patientPortalInvite.deleteMany({ where: { patientId: selected.patientId } });
        await tx.patientPortalLink.updateMany({ where: { patientId: selected.patientId }, data: { enabled: false } });
        return { disabled: true };
      }
      const account = await tx.user.findFirst({ where: { email: selected.email, status: 'ACTIVE', role: { in: [...allowed] }, OR: [{ banned: null }, { banned: false }] }, select: { id: true } });
      if (!account) throw new OutpatientError('The patient must first create a portal account with this email.', 404);
      const links = await tx.patientPortalLink.findMany({ where: { OR: [{ userId: account.id }, { patientId: selected.patientId }] } });
      if (links.some(link => link.userId !== account.id || link.patientId !== selected.patientId)) throw new OutpatientError('The account or patient is already linked to a different record.');
      if (links.some(link => link.enabled)) throw new OutpatientError('Portal access is already active.');
      const code = randomBytes(24).toString('base64url');
      const data = { userId: account.id, actorId: user.id, tokenHash: hash(code), expiresAt: new Date(Date.now() + 30 * 60_000) };
      await tx.patientPortalInvite.upsert({ where: { patientId: selected.patientId }, create: { ...data, patientId: selected.patientId }, update: data });
      return { code, expiresAt: data.expiresAt };
    }), privateResponse);
  } catch (error) { return outpatientErrorResponse(error); }
}

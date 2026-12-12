import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import prisma from '@/lib/dbConnect';
import { labReadScope, labStaffRoles } from '@/lib/record-access';
import { OutpatientError } from '@/lib/outpatient-errors';
import { isValidResultValue } from '@/lib/lab-result-flag';
import type { ReportRow, ResultType } from '@/types/lab-template.types';
import { recordSpecimen, specimenIdentifier } from '@/lib/lab-specimen';

type Actor = { id: string; name: string; role?: string | null };
type SnapshotRow = ReportRow & { resultType?: ResultType; options?: string | null; required?: boolean };
type Snapshot = { name: string; rows: SnapshotRow[]; textResult: string | null; notes: string | null };
export const reportSafetyInclude = {
  laboratoryTest: { include: { parameters: { orderBy: { displayOrder: 'asc' } } } },
  results: true, result: { include: { parameters: true } }, reportRevisions: { orderBy: { version: 'desc' } },
  criticalAlerts: { orderBy: { id: 'asc' }, include: { acknowledgement: true } }, specimen: true,
} satisfies Prisma.LabTestRequestInclude;
type ReportOrder = Prisma.LabTestRequestGetPayload<{ include: typeof reportSafetyInclude }>;

const flag = z.enum(['NORMAL', 'LOW', 'HIGH', 'ABNORMAL', 'NA']);
const version = z.int().positive();
export const reportSafetyChange = z.discriminatedUnion('action', [
  z.object({ action: z.literal('label'), identifier: specimenIdentifier }),
  z.object({ action: z.literal('correct'), version, reason: z.string().trim().min(1).max(2000),
    rows: z.array(z.object({ value: z.string().trim().max(4000), flag: flag.nullable() })).max(500),
    textResult: z.string().trim().max(16000), notes: z.string().trim().max(10000), requestKey: z.uuid(),
    criticalMessage: z.string().trim().max(2000).optional() }),
  z.object({ action: z.literal('flag'), version, message: z.string().trim().min(1).max(2000) }),
  z.object({ action: z.literal('acknowledge'), alertId: version, note: z.string().trim().min(1).max(2000) }),
]);

export function readLabSnapshots(order: ReportOrder) {
  const template = order.templateSnapshot ? JSON.parse(order.templateSnapshot) as typeof order.laboratoryTest : order.laboratoryTest;
  const snapshot = order.releasedReport ? JSON.parse(order.releasedReport) as Pick<Snapshot, 'name' | 'rows'> : null;
  const byParameter = new Map(order.results.map(row => [row.parameterId, row]));
  const rows: SnapshotRow[] = snapshot?.rows ?? (template && order.results.length
    ? template.parameters.map(parameter => {
      const result = byParameter.get(parameter.id);
      return { parameterName: parameter.name, unit: parameter.unit, referenceRange: parameter.referenceRange,
        resultType: parameter.resultType as ResultType, required: parameter.required, options: parameter.options,
        value: result?.value ?? null, flag: result?.flag as ReportRow['flag'] ?? null };
    }) : (order.result?.parameters ?? []).map(parameter => ({
      parameterName: parameter.parameterName, unit: parameter.unit, referenceRange: parameter.referenceRange,
      value: String(parameter.resultValue), flag: parameter.flag as ReportRow['flag'],
    })));
  const initialRevision = order.reportRevisions.at(-1);
  const frozen = initialRevision ? (JSON.parse(initialRevision.snapshot) as { original?: Snapshot }).original : undefined;
  const original = frozen ?? { name: snapshot?.name ?? template?.name ?? order.testName, rows,
    textResult: order.textResult, notes: order.resultNotes ?? order.result?.comment ?? null };
  const latest = order.reportRevisions[0];
  return { original, current: latest ? JSON.parse(latest.snapshot) as Snapshot : original, version: latest?.version ?? 1 };
}

export async function criticalQueue(actor: Actor) {
  return prisma.labCriticalAlert.findMany({ where: { request: labReadScope(actor), acknowledgement: null },
    orderBy: { id: 'desc' }, take: 100, select: { id: true, requestId: true, flaggedAt: true, version: true,
      request: { select: { testName: true, patient: { select: { firstName: true, lastName: true } } } } } });
}

export async function writeReportSafety(actor: Actor, id: number, input: z.infer<typeof reportSafetyChange>) {
  const doctor = actor.role === 'DOCTOR';
  if (input.action === 'acknowledge' ? !doctor : !labStaffRoles.some(role => role === actor.role)) {
    throw new OutpatientError('This action requires the responsible laboratory staff member or ordering doctor.', 403);
  }
  return prisma.$transaction(async tx => {
    const order = await tx.labTestRequest.findFirst({ where: { id, ...labReadScope(actor) }, include: reportSafetyInclude });
    if (!order) throw new OutpatientError('Lab order not found.', 404);
    if (input.action === 'label') {
      if (!['SAMPLE_COLLECTED', 'IN_PROGRESS'].includes(order.status)) throw new OutpatientError('Record specimen IDs on collected or processing orders.');
      return recordSpecimen(tx, id, actor.id, input.identifier);
    }
    if (order.status !== 'COMPLETED') throw new OutpatientError('Release the lab report first.');
    if (input.action === 'acknowledge') {
      const alert = order.criticalAlerts.find(row => row.id === input.alertId);
      if (!alert) throw new OutpatientError('Critical result alert not found.', 404);
      if (alert.acknowledgement) {
        if (alert.acknowledgement.actorId === actor.id && alert.acknowledgement.note === input.note) return alert.acknowledgement;
        throw new OutpatientError('This alert has already been acknowledged.');
      }
      return tx.labCriticalAcknowledgement.create({ data: { alertId: alert.id, actorId: actor.id, actorName: actor.name, note: input.note } });
    }
    const author = { authorId: actor.id, authorName: actor.name };
    const report = readLabSnapshots(order);
    if (input.action === 'flag') {
      if (report.version !== input.version) throw new OutpatientError('The report version changed. Review the latest report.');
      if (order.criticalAlerts.some(alert => alert.version === input.version)) throw new OutpatientError('This report version already has a critical result alert.');
      return tx.labCriticalAlert.create({ data: { requestId: id, version: input.version, message: input.message, ...author } });
    }
    const baseline = input.version === 1 ? report.original :
      order.reportRevisions.find(row => row.version === input.version)?.snapshot;
    const priorSnapshot = typeof baseline === 'string' ? JSON.parse(baseline) as Snapshot : baseline;
    if (!priorSnapshot || input.rows.length !== priorSnapshot.rows.length) throw new OutpatientError('Use the values from the report version being corrected.', 400);
    const correctedRows = priorSnapshot.rows.map((row, index) => {
      const { value, flag } = input.rows[index];
      if ((row.required && !value) || (row.resultType && !isValidResultValue(row.resultType, value, row.options))) {
        throw new OutpatientError(`Enter a valid corrected value for ${row.parameterName}.`, 400);
      }
      return { ...row, value: value || null, flag: value ? flag : null };
    });
    if (!correctedRows.some(row => row.value) && !input.textResult && !input.notes) throw new OutpatientError('Enter a result before publishing a correction.', 400);
    const snapshot = JSON.stringify({ name: priorSnapshot.name, rows: correctedRows, textResult: input.textResult || null, notes: input.notes || null,
      ...(input.version === 1 ? { original: report.original } : {}), criticalMessage: input.criticalMessage || null });
    const previous = await tx.labReportRevision.findUnique({ where: { requestKey: input.requestKey } });
    if (previous) {
      if (previous.requestId !== id || previous.authorId !== actor.id || previous.version !== input.version + 1 ||
        previous.reason !== input.reason || previous.snapshot !== snapshot) {
        throw new OutpatientError('This correction request key has already been used.');
      }
      return previous;
    }
    if (input.version !== report.version) throw new OutpatientError('The report version changed. Review the latest report.');
    const published = await tx.labReportRevision.create({ data: { requestId: id, version: report.version + 1, snapshot,
      reason: input.reason, requestKey: input.requestKey, ...author } });
    if (input.criticalMessage) await tx.labCriticalAlert.create({ data: { requestId: id, version: published.version, message: input.criticalMessage, ...author } });
    return published;
  });
}

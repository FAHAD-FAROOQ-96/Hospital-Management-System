'use server';

import { revalidatePath } from 'next/cache';
import { notFound } from 'next/navigation';
import { recordRead } from '@/lib/record-audit';
import prisma from '@/lib/dbConnect';
import { requireRole } from '@/lib/server-auth';
import { labReaderRoles, labReadScope, labStaffRoles } from '@/lib/record-access';
import { changeLabOrder, labChange } from '@/lib/lab-order';
import { readLabSnapshots, reportSafetyInclude } from '@/lib/lab-report-safety';
import type { ResultFormData } from '@/types/lab-template.types';

async function requireLabAccess() {
  return requireRole(...labStaffRoles);
}

export async function getResultFormData(labTestRequestId: number): Promise<ResultFormData> {
  await requireLabAccess();

  const request = await prisma.labTestRequest.findUnique({
    where: { id: labTestRequestId },
    include: {
      prescription: {
        include: {
          appointment: true,
        },
      },
      doctor: true,
      laboratoryTest: { include: { parameters: { orderBy: { displayOrder: 'asc' } }, discountRules: { orderBy: { percent: 'asc' } } } },
      results: true,
      specimen: true,
    },
  });

  if (!request) notFound();


  const appointment = request.prescription?.appointment;
  const template = request.templateSnapshot ? JSON.parse(request.templateSnapshot) as typeof request.laboratoryTest : request.laboratoryTest;

  const results: Record<string, string> = {};
  for (const p of (template?.parameters ?? [])) results[p.id] = '';
  for (const r of request.results) if (r.value != null) results[r.parameterId] = r.value;

  return {
    labTestRequestId: request.id,
    status: request.status,
    patient: {
      name: appointment ? `${appointment.firstName} ${appointment.lastName}` : 'Unknown Patient',
      patientId: request.patientId,
      age: appointment?.age ?? null,
      gender: appointment?.gender ?? null,
    },
    doctor: { name: request.doctor?.name ?? null },
    laboratoryTest: template as ResultFormData["laboratoryTest"],
    testName: request.testName,
    specimenId: request.specimen?.identifier ?? null,
    results,
    resultNotes: request.resultNotes ?? null,
    resultDate: request.resultDate ? request.resultDate.toISOString() : null,
    completedAt: request.completedAt ? request.completedAt.toISOString() : null,
    followUpDate: request.followUpDate ? request.followUpDate.toISOString() : null,
    basePriceAtRequest: request.basePriceAtRequest ?? null,
    discountPercent: request.discountPercent ?? null,
    discountAmount: request.discountAmount ?? null,
    finalPrice: request.finalPrice ?? null,
  };
}

interface SaveResultsInput {
  labTestRequestId: number;
  values: { parameterId: string; value: string }[];
  resultNotes?: string;
  followUpDate?: string | null;
  discountPercent?: number | null;
  markComplete: boolean;
}

export async function saveTestResults(input: SaveResultsInput) {
  const { user } = await requireLabAccess();
  const { markComplete, labTestRequestId, ...result } = input;
  const change = labChange.parse({ ...result, action: markComplete ? 'release' : 'draft', resultNotes: result.resultNotes ?? '' });
  await changeLabOrder(labTestRequestId, user.id, change);
  revalidatePath('/laboratory/tests');
  return getResultFormData(labTestRequestId);
}
export async function getLabReport(id: number) {
  const { user } = await requireRole(...labReaderRoles);
  if (!Number.isSafeInteger(id) || id < 1) notFound();
  const request = await prisma.labTestRequest.findFirst({
    where: { id, AND: [labReadScope(user)], ...(user.role === 'DOCTOR' ? { status: 'COMPLETED' } : {}) },
    include: { ...reportSafetyInclude, prescription: { select: { appointment: { select: { firstName: true, lastName: true } } } } },
  });
  if (!request) notFound();
  const appointment = request.prescription.appointment;
  const { original, current, version } = readLabSnapshots(request);
  await recordRead(user, 'LAB_REPORT', id);
  return {
    patientName: [appointment.firstName, appointment.lastName].join(' '),
    testName: current.name, status: request.status, rows: current.rows, textResult: current.textResult, resultNotes: current.notes,
    resultDate: (request.reportRevisions[0]?.publishedAt ?? request.resultDate ?? request.result?.performedAt)?.toISOString() ?? null,
    followUpDate: request.followUpDate?.toISOString() ?? null,
    original, version, specimenId: request.specimen?.identifier ?? null, canManage: user.role !== 'DOCTOR',
    revisions: request.reportRevisions.map(row => {
      const { name, rows, textResult, notes } = JSON.parse(row.snapshot) as typeof original;
      return { version: row.version, reason: row.reason, authorName: row.authorName,
        publishedAt: row.publishedAt.toISOString(), name, rows, textResult, notes };
    }),
    alerts: request.criticalAlerts.map(row => ({ id: row.id, message: row.message, version: row.version, authorName: row.authorName,
      flaggedAt: row.flaggedAt.toISOString(), acknowledgement: row.acknowledgement ? { actorName: row.acknowledgement.actorName,
        acknowledgedAt: row.acknowledgement.acknowledgedAt.toISOString(), note: row.acknowledgement.note } : null })),
  };
}

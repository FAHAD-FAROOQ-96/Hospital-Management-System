'use server';

import { revalidatePath } from 'next/cache';
import { notFound } from 'next/navigation';
import prisma from '@/lib/dbConnect';
import { requireRole } from '@/lib/server-auth';
import { labReaderRoles, labReadScope, labStaffRoles } from '@/lib/record-access';
import { changeLabOrder, labChange } from '@/lib/lab-order';
import type { ResultFormData, ReportRow } from '@/types/lab-template.types';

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
    },
  });

  if (!request) notFound();


  const appointment = request.prescription?.appointment;

  const results: Record<string, string> = {};
  for (const p of (request.laboratoryTest?.parameters ?? [])) results[p.id] = '';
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
    laboratoryTest: request.laboratoryTest as ResultFormData["laboratoryTest"],
    testName: request.testName,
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
export async function getLabReport(labTestRequestId: number) {
  const { user } = await requireRole(...labReaderRoles);
  if (!Number.isSafeInteger(labTestRequestId) || labTestRequestId < 1) notFound();
  const request = await prisma.labTestRequest.findUnique({
    where: { id: labTestRequestId, AND: [labReadScope(user)], ...(user.role === 'DOCTOR' ? { status: 'COMPLETED' } : {}) },
    include: {
      prescription: {
        include: {
          appointment: true,
        },
      },
      laboratoryTest: { include: { parameters: { orderBy: { displayOrder: 'asc' } } } },
      results: true,
      result: { include: { parameters: true } },
    },
  });
  if (!request) notFound();

  const appointment = request.prescription?.appointment;
  const resultsByParam = new Map(request.results.map((r: any) => [r.parameterId, r]));

  const snapshot = request.releasedReport ? JSON.parse(request.releasedReport) as { name: string; rows: ReportRow[] } : null;
  const rows: ReportRow[] = snapshot?.rows ?? (request.laboratoryTest && request.results.length
    ? request.laboratoryTest.parameters.map((p: any) => {
        const result = resultsByParam.get(p.id) as any;
        return {
          parameterName: p.name,
          unit: p.unit,
          referenceRange: p.referenceRange,
          value: result?.value ?? null,
          flag: result?.flag ?? null,
        };
      })
    : (request.result?.parameters ?? []).map((p) => ({
        parameterName: p.parameterName,
        unit: p.unit,
        referenceRange: p.referenceRange,
        value: String(p.resultValue),
        flag: p.flag as ReportRow["flag"],
      })));

  return {
    patientName: appointment ? `${appointment.firstName} ${appointment.lastName}` : 'Unknown Patient',
    testName: snapshot?.name ?? request.laboratoryTest?.name ?? request.testName,
    status: request.status,
    resultDate: (request.resultDate ?? request.result?.performedAt)?.toISOString() ?? null,
    completedAt: request.completedAt ? request.completedAt.toISOString() : null,
    followUpDate: request.followUpDate ? request.followUpDate.toISOString() : null,
    textResult: request.textResult ?? null,
    resultNotes: request.resultNotes ?? request.result?.comment ?? null,
    rows,
  };
}

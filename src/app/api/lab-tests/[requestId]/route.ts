import { errorMessage } from '@/lib/error-message';
import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/dbConnect';
import { LAB_TEST_DEFINITIONS } from '@/lib/labTestDefinitions';
import type { LabTestKey, LabTestReportData } from '@/types/labTest.types';
import { authorizeRoleApi, requireRoleApi } from '@/lib/server-auth';
import { labReaderRoles, labReadScope, labStaffRoles } from '@/lib/record-access';
import { readLabSnapshots, reportSafetyInclude } from '@/lib/lab-report-safety';

function getTestDefinition(testKey: string | null) {
  const key = (testKey ?? '') as LabTestKey;
  const def = LAB_TEST_DEFINITIONS[key];
  if (!def) throw new Error(`Unknown or missing test type: ${testKey}`);
  return def;
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ requestId: string }> }) {
  const { denied, user } = await authorizeRoleApi(...labReaderRoles);
  if (denied) return denied;
  try {
    const resolvedParams = await params;
    const testKey = req.nextUrl.searchParams.get('test');
    const testDefinition = getTestDefinition(testKey);
    const labTestRequestIdInt = parseInt(resolvedParams.requestId, 10);

    if (isNaN(labTestRequestIdInt)) {
      return NextResponse.json({ error: 'Invalid lab test request ID.' }, { status: 400 });
    }

    const labRequest = await prisma.labTestRequest.findUnique({
      where: { id: labTestRequestIdInt, AND: [labReadScope(user)], ...(user.role === 'DOCTOR' ? { status: 'COMPLETED' } : {}) },
      include: {
        ...reportSafetyInclude,
        patient: true,
        prescription: { select: { appointment: { select: { age: true } } } },
        doctor: true,
      },
    });

    if (!labRequest) {
      return NextResponse.json({ error: 'Lab test request not found.' }, { status: 404 });
    }

    const results: Record<string, string> = {};
    for (const p of testDefinition.parameters) results[p.key] = '';
    const { current, version } = readLabSnapshots(labRequest);
    for (const stored of current.rows) {
      if (Object.hasOwn(results, stored.parameterName)) results[stored.parameterName] = stored.value ?? '';
    }

    const data: LabTestReportData = {
      labTestRequestId: String(labRequest.id),
      testKey: testDefinition.key,
      status: labRequest.status === 'COMPLETED' || labRequest.result?.status === 'COMPLETED' ? 'COMPLETED' : 'DRAFT',
      sampleType: labRequest.result?.sampleType ?? testDefinition.sampleTypeOptions?.[0],
      performedBy: labRequest.result?.performedBy ?? '',
      comment: [current.textResult, current.notes].filter(Boolean).join('\n\n'),
      patient: {
        patientName: [labRequest.patient.firstName, labRequest.patient.lastName].filter(Boolean).join(' ') || `Patient ${labRequest.patient.id}`,
        patientId: `PAT-${labRequest.patient.id.toString().padStart(5, '0')}`,
        age: labRequest.prescription.appointment.age,
        gender: labRequest.patient.gender ?? '',
        doctor: labRequest.doctor?.name ?? '',
        testRequestId: `LTR-${labRequest.id.toString().padStart(6, '0')}`,
        sampleCollectionDate: labRequest.result?.sampleCollectedAt ? labRequest.result.sampleCollectedAt.toISOString() : null,
        reportDate: labRequest.result?.performedAt ? labRequest.result.performedAt.toISOString() : null,
      },
      results,
    };

    return NextResponse.json({ data, version, specimenId: labRequest.specimen?.identifier ?? null });
  } catch (err) {
    return NextResponse.json({ error: errorMessage(err, 'Failed to load lab test request.') }, { status: 500 });
  }
}

export async function PATCH() {
  const denied = await requireRoleApi(...labStaffRoles);
  if (denied) return denied;
  return NextResponse.json({ error: 'Open this order from the laboratory work queue to record results.' }, { status: 410 });
}

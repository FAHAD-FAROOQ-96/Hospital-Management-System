import { NextRequest, NextResponse } from 'next/server';
import { getPrescriptionById } from '../../../../modules/prescription/prescription.service';
import { authorizeRoleApi } from '@/lib/server-auth';
import { prescriptionReaderRoles, prescriptionReadScope } from '@/lib/record-access';

interface RouteContext {
  params: Promise<{ prescriptionId: string }>;
}

export async function GET(_req: NextRequest, context: RouteContext) {
  const { denied, user } = await authorizeRoleApi(...prescriptionReaderRoles);
  if (denied) return denied;
  try {
    const { prescriptionId } = await context.params;
    const id = parseInt(prescriptionId, 10);

    if (isNaN(id) || id <= 0) {
      return NextResponse.json(
        { error: 'Invalid prescription ID.' },
        { status: 400 }
      );
    }

    const prescription = await getPrescriptionById(id, prescriptionReadScope(user));

    if (!prescription) {
      return NextResponse.json(
        { error: 'Prescription not found.' },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, data: prescription }, { status: 200 });
  } catch (error: any) {
    console.error('[GET /api/prescriptions/[prescriptionId]]', error);
    return NextResponse.json(
      { error: 'Failed to load prescription. Please try again.' },
      { status: 500 }
    );
  }
}

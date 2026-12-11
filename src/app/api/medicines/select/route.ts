import { NextResponse } from 'next/server';
import prisma from '../../../../lib/dbConnect';
import { authorizeRoleApi } from '@/lib/server-auth';
import { getAssignedAppointmentForOrder } from '@/modules/appointment/appointment.queries';

/**
 * POST /api/medicines/select
 * Called when a doctor selects a medicine for a prescription.
 * - If OUT_OF_STOCK or DISCONTINUED → auto-create MedicineRequest
 * - If AVAILABLE or LOW_STOCK → confirm availability
 */
export async function POST(request: Request) {
  const { denied, user } = await authorizeRoleApi('DOCTOR');
  if (denied) return denied;
  try {
    const body = await request.json();
    const medicineId = Number(body.medicineId);
    const appointmentId = Number(body.appointmentId);

    if (!Number.isSafeInteger(medicineId) || medicineId < 1 || !Number.isSafeInteger(appointmentId) || appointmentId < 1) {
      return NextResponse.json(
        { error: 'Valid medicine and appointment IDs are required.' },
        { status: 400 }
      );
    }
    const appointment = await getAssignedAppointmentForOrder(appointmentId, user.id);
    if (!appointment?.doctorId || !appointment.patientId) {
      return NextResponse.json({ error: 'Appointment not found.' }, { status: 404 });
    }

    const medicine = await prisma.medicine.findFirst({
      where: { id: medicineId, deletedAt: null },
    });

    if (!medicine) {
      return NextResponse.json({ error: 'Medicine not found' }, { status: 404 });
    }

    // Trigger request for OUT_OF_STOCK or DISCONTINUED
    if (medicine.status === 'OUT_OF_STOCK' || medicine.status === 'DISCONTINUED') {
      await prisma.medicineRequest.create({
        data: {
          medicineName:      medicine.medicineName,
          requestedByDoctor: appointment.doctorId,
          patientId: appointment.patientId,
          appointmentId: appointment.id,
          status:            'PENDING',
        },
      });

      return NextResponse.json({
        status:  medicine.status,
        message: `Medicine is ${medicine.status}. A MedicineRequest has been automatically created.`,
      });
    }

    return NextResponse.json({
      status:  medicine.status,
      message: `Medicine is ${medicine.status}.`,
    });
  } catch (error) {
    console.error('[POST /api/medicines/select] Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

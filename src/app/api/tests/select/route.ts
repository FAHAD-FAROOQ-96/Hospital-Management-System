import { NextResponse } from 'next/server';
import prisma from '@/lib/dbConnect';
import { authorizeRoleApi } from '@/lib/server-auth';
import { getAssignedAppointmentForOrder } from '@/modules/appointment/appointment.queries';

export async function POST(request: Request) {
  const { denied, user } = await authorizeRoleApi('DOCTOR');
  if (denied) return denied;
  try {
    const body = await request.json();
    const testId = Number(body.testId);
    const appointmentId = Number(body.appointmentId);

    if (!Number.isSafeInteger(testId) || testId < 1 || !Number.isSafeInteger(appointmentId) || appointmentId < 1) {
      return NextResponse.json(
        { error: 'Valid test and appointment IDs are required.' },
        { status: 400 }
      );
    }
    const appointment = await getAssignedAppointmentForOrder(appointmentId, user.id);
    if (!appointment?.doctorId || !appointment.patientId) {
      return NextResponse.json({ error: 'Appointment not found.' }, { status: 404 });
    }

    const test = await prisma.test.findUnique({
      where: { id: testId, deletedAt: null }
    });

    if (!test) {
      return NextResponse.json({ error: 'Test not found' }, { status: 404 });
    }

    if (test.status === 'NOT_AVAILABLE') {
      // Automatically create TestRequest since test is not available
      await prisma.testRequest.create({
        data: {
          testName: test.testName,
          doctorId: appointment.doctorId,
          patientId: appointment.patientId,
          appointmentId: appointment.id,
          status: 'PENDING'
        }
      });

      return NextResponse.json({ 
        status: 'NOT_AVAILABLE', 
        message: 'Test is NOT_AVAILABLE. A TestRequest has been automatically created.' 
      });
    }

    return NextResponse.json({ 
      status: 'AVAILABLE', 
      message: 'Test is AVAILABLE.' 
    });

  } catch (error) {
    console.error('Error in test selection logic:', error);
    return NextResponse.json(
      { error: 'Internal Server Error' },
      { status: 500 }
    );
  }
}

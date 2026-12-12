import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { authorizeRoleApi } from '@/lib/server-auth';
import { appointmentReaderRoles, appointmentReadScope, bookingRoles } from '@/lib/record-access';
import { getAllAppointments, createAppointment, PatientSelectionConflict } from '@/modules/appointment/appointment.service';
import { createAppointmentSchema } from '@/modules/appointment/appointment.schema';
import { normalizeCnic } from '@/modules/patient/patient-identity';
import { SchedulingError } from '@/modules/appointment/scheduling';

import prisma from '@/lib/dbConnect';
import { OutpatientError } from '@/lib/outpatient-errors';

export async function GET() {
  const { denied, user } = await authorizeRoleApi(...appointmentReaderRoles);
  if (denied) return denied;

  try {
    const appointments = await getAllAppointments(appointmentReadScope(user));
    return NextResponse.json(appointments, { status: 200 });
  } catch {
    return NextResponse.json({ error: 'Failed to fetch appointments' }, { status: 500 });
  }
}

const DEFAULT_FEES: Record<string, number> = {
  CHECKUP: 500,
  CONSULTATION: 1000,
  FOLLOW_UP: 300,
  SESSION: 1500,
  OPERATION: 10000,
  EMERGENCY: 2000,
};

export async function POST(request: Request) {
  const { denied, user } = await authorizeRoleApi(...bookingRoles);
  if (denied) return denied;
  try {
    const parsed = createAppointmentSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid appointment details', details: parsed.error.issues }, { status: 400 });
    }
    const { patientId, appointmentDate, appointmentTime, doctorId, smsReminders, ...data } = parsed.data;
    if (data.cnic?.trim() && !normalizeCnic(data.cnic)) {
      return NextResponse.json({ error: 'Enter a 13-digit CNIC or leave the field empty.' }, { status: 400 });
    }

    // Look up the active fee for this appointment type
    const typeKey = data.appointmentType.toUpperCase().replace(' ', '_');
    const feeSetting = await prisma.appointmentFeeSetting.findUnique({
      where: { appointmentType: typeKey },
    });
    const fee = feeSetting ? feeSetting.fee : (DEFAULT_FEES[typeKey] ?? 500);
    
    const appointment = await createAppointment({
      ...data,
      fee,
      createdByUserId: user.id,
    }, { appointmentDate, appointmentTime, doctorId }, patientId, smsReminders);
    
    return NextResponse.json(appointment, { status: 201 });
  } catch (error) {
    if (error instanceof SchedulingError || error instanceof OutpatientError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof PatientSelectionConflict) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        return NextResponse.json({ error: 'This CNIC is already assigned to another patient.' }, { status: 409 });
      }
      if (error.code === 'P2003') {
        return NextResponse.json({ error: 'The selected doctor or patient is no longer available.' }, { status: 400 });
      }
    }
    console.error('Failed to create appointment:', error);
    return NextResponse.json({ error: 'Failed to create appointment' }, { status: 500 });
  }
}

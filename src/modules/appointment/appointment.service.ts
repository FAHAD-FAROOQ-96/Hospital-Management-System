import { Prisma } from '@prisma/client';
import prisma from '@/lib/dbConnect';
import { canonicalPatientId } from '@/modules/patient/canonical-patient';
import { normalizeCnic } from '@/modules/patient/patient-identity';
import { reserveSchedule, type Schedule } from './scheduling';
import { setAppointmentSms } from '@/lib/appointment-reminders';

export class PatientSelectionConflict extends Error {}

const appointmentRelations = {
  doctor: { select: { id: true, name: true } },
  createdBy: {
    select: {
      id: true,
      name: true,
      role: true,
      employee: { select: { firstName: true, lastName: true } },
    },
  },
} satisfies Prisma.AppointmentInclude;

export const createAppointment = async (
  data: Omit<Prisma.AppointmentUncheckedCreateInput, 'patientId' | keyof Schedule>,
  schedule: Schedule,
  selectedPatientId?: number,
  smsReminders = false,
) => {
  const cnic = normalizeCnic(data.cnic);

  return prisma.$transaction(async (tx) => {
    async function book(patientId: number) {
      const slot = await reserveSchedule(tx, schedule, patientId);
      const visit = await tx.appointment.create({ data: { ...data, ...slot, patientId } });
      if (smsReminders && data.createdByUserId) await setAppointmentSms(tx, visit, data.createdByUserId, true, visit.phone);
      return visit;
    }
    if (selectedPatientId !== undefined) {
      const patientId = await canonicalPatientId(tx, selectedPatientId);
      if (!patientId) throw new PatientSelectionConflict('The selected patient no longer exists.');
      if (cnic) {
        const result = await tx.patient.updateMany({
          where: { id: patientId, OR: [{ cnic: null }, { cnic }] },
          data: { cnic },
        });
        if (result.count !== 1) {
          throw new PatientSelectionConflict('The identity number does not match the selected patient.');
        }

      }

      return book(patientId);
    }

    const { firstName, lastName, gender, phone, location } = data;
    const profile = { firstName, lastName, gender, phone, location };
    const patient = cnic
      ? await tx.patient.upsert({ where: { cnic }, create: { ...profile, cnic }, update: { cnic }, select: { id: true } })
      : await tx.patient.create({ data: profile, select: { id: true } });
    return book(patient.id);
  });
};

export const getAppointmentById = async (id: number) => {
  try {
    const appointment = await prisma.appointment.findUnique({
      where: { id },
    });
    return appointment;
  } catch (error) {
    console.error(`Error fetching appointment with id ${id}:`, error);
    throw new Error('Failed to fetch appointment');
  }
};

export const getAllAppointments = async (where: Prisma.AppointmentWhereInput) => {
  try {
    const appointments = await prisma.appointment.findMany({
      where,
      include: appointmentRelations,
      omit: { paymentScreenshot: true, cnic: true },
      orderBy: { createdAt: 'desc' },
    });
    return appointments;
  } catch (error) {
    console.error('Error fetching appointments:', error);
    throw new Error('Failed to fetch appointments');
  }
};


export const updateAppointment = async (id: number, data: Prisma.AppointmentUpdateInput) => {
  try {
    const appointment = await prisma.appointment.update({
      where: { id },
      data,
    });
    return appointment;
  } catch (error) {
    console.error(`Error updating appointment with id ${id}:`, error);
    throw new Error('Failed to update appointment');
  }
};

export const deleteAppointment = async (id: number) => {
  try {
    const appointment = await prisma.appointment.delete({
      where: { id },
    });
    return appointment;
  } catch (error) {
    console.error(`Error deleting appointment with id ${id}:`, error);
    throw new Error('Failed to delete appointment');
  }
};

export const searchAppointmentsByPhone = async (phone: string, scope: Prisma.AppointmentWhereInput) => {
  try {
    const appointments = await prisma.appointment.findMany({
      where: { AND: [scope, { phone: { contains: phone } }] },
      include: appointmentRelations,
      omit: { paymentScreenshot: true, cnic: true },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return appointments;
  } catch (error) {
    console.error('Error searching appointments by phone:', error);
    throw new Error('Failed to search appointments by phone');
  }
};

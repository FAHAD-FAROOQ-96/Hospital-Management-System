import prisma from '@/lib/dbConnect';
import { assignedAppointments } from '@/lib/record-access';
import { hospitalDate } from './calendar';

function todayBoundaries() {
  const date = hospitalDate();
  const day = new Date(`${date}T00:00:00Z`);
  const localDay = new Date(`${date}T00:00:00+05:00`);
  return { day, tomorrow: new Date(day.getTime() + 86400000), localDay, localTomorrow: new Date(localDay.getTime() + 86400000) };
}

export function getAssignedAppointmentForOrder(appointmentId: number, userId: string) {
  return prisma.appointment.findUnique({
    where: { id: appointmentId, status: { notIn: ['CANCELLED', 'NO_SHOW'] }, AND: [assignedAppointments(userId)] },
    select: { id: true, patientId: true, doctorId: true },
  });
}

/**
 * Returns today's appointments for a specific doctor.
 * 
 * Appointments are matched when EITHER:
 *  - appointmentDate falls on today  (new-style records)
 *  - appointmentDate is null AND createdAt falls on today  (legacy records)
 * 
 * This ensures existing appointments still appear while the system
 * transitions to using explicit appointmentDate values.
 */
export async function getTodayAppointmentsForDoctor(doctorId: number) {
  const { day: today, tomorrow, localDay, localTomorrow } = todayBoundaries();

  return prisma.appointment.findMany({
    where: {
      doctorId,
      OR: [
        // New records: explicit appointmentDate set to today
        {
          appointmentDate: {
            gte: today,
            lt: tomorrow,
          },
        },
        // Legacy records: no appointmentDate but created today
        {
          appointmentDate: null,
          createdAt: {
            gte: localDay,
            lt: localTomorrow,
          },
        },
      ],
    },
    orderBy: [
      { appointmentDate: 'asc' },
      { appointmentTime: 'asc' },
      { createdAt: 'asc' },
    ],
    include: {
      patient: true,
    },
  });
}

/**
 * Returns ALL appointments for a specific doctor (no date filter).
 * Used on the /doctor/appointments full-list page.
 */
export async function getAllAppointmentsForDoctor(doctorId: number) {
  return prisma.appointment.findMany({
    where: { doctorId },
    orderBy: [
      { appointmentDate: 'asc' },
      { appointmentTime: 'asc' },
      { createdAt: 'desc' },
    ],
    include: {
      patient: true,
    },
  });
}

/**
 * Returns today's appointments across all doctors.
 * Same dual-filter logic as above.
 */
export async function getAllTodayAppointments() {
  const { day: today, tomorrow, localDay, localTomorrow } = todayBoundaries();

  return prisma.appointment.findMany({
    where: {
      OR: [
        {
          appointmentDate: {
            gte: today,
            lt: tomorrow,
          },
        },
        {
          appointmentDate: null,
          createdAt: {
            gte: localDay,
            lt: localTomorrow,
          },
        },
      ],
    },
    orderBy: [
      { appointmentDate: 'asc' },
      { appointmentTime: 'asc' },
      { createdAt: 'asc' },
    ],
    include: {
      patient: true,
      doctor: true,
    },
  });
}

/**
 * Returns ALL appointments across all doctors (no date filter).
 * Used on the /reception/appointments full-list page.
 */
export async function getAllAppointments() {
  return prisma.appointment.findMany({
    orderBy: [
      { appointmentDate: 'asc' },
      { appointmentTime: 'asc' },
      { createdAt: 'desc' },
    ],
    include: {
      patient: true,
      doctor: true,
      createdBy: {
        select: { id: true, name: true, email: true, role: true },
      },
    },
  });
}

/**
 * Finds the Doctor profile record linked to a Better Auth userId.
 */
export async function getDoctorByUserId(userId: string) {
  return prisma.doctor.findUnique({
    where: { userId },
  });
}

/**
 * Ensures a doctor profile exists for a user with the DOCTOR role.
 * This fixes older/missing records where the Better Auth user role is DOCTOR
 * but the linked Doctor row was never created.
 */
export async function ensureDoctorProfileForUser(
  userId: string,
  fallbackName?: string | null,
  fallbackDepartment?: string | null,
) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  });

  if (user?.role !== "DOCTOR") {
    return null;
  }

  const existingDoctor = await getDoctorByUserId(userId);
  if (existingDoctor) return existingDoctor;

  const employee = await prisma.employee.findUnique({
    where: { userId },
  });

  const name =
    fallbackName?.trim() ||
    [employee?.firstName, employee?.lastName].filter(Boolean).join(" ").trim() ||
    "Doctor";

  return prisma.doctor.upsert({
    where: { userId },
    update: { userId },
    create: {
      userId,
      name,
      department: fallbackDepartment ?? employee?.department ?? null,
    },
  });
}

import type { Prisma } from '@prisma/client';
import { activePatient } from '@/modules/patient/canonical-patient';

type StaffUser = { id: string; role?: string | null };

export const bookingRoles = ['ADMIN', 'SUPER_ADMIN', 'RECEPTIONIST'] as const;
export const appointmentReaderRoles = [...bookingRoles, 'DOCTOR'] as const;
export const prescriptionReaderRoles = ['ADMIN', 'SUPER_ADMIN', 'DOCTOR'] as const;
export const labStaffRoles = ['ADMIN', 'SUPER_ADMIN', 'LAB_TECHNICIAN'] as const;
export const labReaderRoles = [...labStaffRoles, 'DOCTOR'] as const;

export function assignedAppointments(userId: string): Prisma.AppointmentWhereInput {
  return { doctor: { userId } };
}

export function appointmentReadScope(user: StaffUser): Prisma.AppointmentWhereInput {
  if (bookingRoles.some(role => role === user.role)) return {};
  return user.role === 'DOCTOR' ? assignedAppointments(user.id) : { id: { in: [] } };
}

export function patientReadScope(user: StaffUser): Prisma.PatientWhereInput {
  if (bookingRoles.some(role => role === user.role)) return activePatient;
  if (user.role === 'DOCTOR') {
    return {
      ...activePatient,
      OR: [
        { appointments: { some: assignedAppointments(user.id) } },
        { prescriptions: { some: { doctor: { userId: user.id } } } },
      ],
    };
  }
  if (user.role === 'LAB_TECHNICIAN') return { ...activePatient, labTestRequests: { some: {} } };
  return { id: { in: [] } };
}

export function prescriptionReadScope(user: StaffUser): Prisma.PrescriptionWhereInput {
  if (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN') return {};
  if (user.role === 'DOCTOR') {
    return { OR: [{ doctor: { userId: user.id } }, { appointment: assignedAppointments(user.id) }] };
  }
  return { id: { in: [] } };
}

export function labReadScope(user: StaffUser): Prisma.LabTestRequestWhereInput {
  if (labStaffRoles.some(role => role === user.role)) return {};
  return user.role === 'DOCTOR' ? { doctor: { userId: user.id } } : { id: { in: [] } };
}

import prisma from '@/lib/dbConnect';
import { canonicalPatientId } from './canonical-patient';
import { patientReadScope } from '@/lib/record-access';
import { hospitalDate } from '@/modules/appointment/calendar';

/**
 * Fetches the complete history of a patient, including:
 * - Demographics derived from the latest appointment
 * - All appointments
 * - All prescriptions (including medicines and tests)
 * - All lab test requests (including results)
 */
export async function getPatientHistory(requestedId: number, doctorUserId: string) {
  const patientId = await canonicalPatientId(prisma, requestedId);
  if (!patientId) return null;
  const patient = await prisma.patient.findUnique({
    where: { id: patientId, AND: [patientReadScope({ id: doctorUserId, role: 'DOCTOR' })] },
    select: { firstName: true, lastName: true, gender: true, phone: true, cnic: true, dateOfBirth: true },
  });
  if (!patient) return null;
  // 1. Fetch appointments
  const appointments = await prisma.appointment.findMany({
    where: { patientId },
    orderBy: [
      { appointmentDate: 'desc' },
      { createdAt: 'desc' },
    ],
    include: {
      doctor: true,
    }
  });

  // 2. Fetch prescriptions
  const prescriptions = await prisma.prescription.findMany({
    where: { patientId },
    orderBy: { createdAt: 'desc' },
    include: {
      doctor: true,
      medicines: {
        include: {
          medicine: true,
        },
      },
      tests: {
        include: {
          test: true,
        },
      },
    },
  });

  // 3. Fetch lab test requests
  const labTestRequests = await prisma.labTestRequest.findMany({
    where: { patientId, doctor: { userId: doctorUserId } },
    orderBy: { requestedAt: 'desc' },
    include: {
      reportRevisions: { take: 1, orderBy: { version: 'desc' }, select: { version: true } },
      doctor: true,
      laboratoryTest: true,
      result: {
        include: {
          parameters: true,
        },
      },
      prescription: {
        select: {
          appointmentId: true,
        },
      },
      results: {
        include: {
          parameter: true,
        }
      }
    },
  });

  const latest = appointments[0];
  const today = hospitalDate();
  const birth = patient.dateOfBirth?.toISOString().slice(0, 10);
  const age = birth
    ? Number(today.slice(0, 4)) - Number(birth.slice(0, 4)) - Number(today.slice(5) < birth.slice(5))
    : latest?.age;
  const demographics = {
    firstName: patient.firstName ?? latest?.firstName,
    lastName: patient.lastName ?? latest?.lastName,
    age,
    gender: patient.gender ?? latest?.gender,
    phone: patient.phone ?? latest?.phone,
    cnic: patient.cnic ?? latest?.cnic,
  };

  return {
    patientId,
    demographics,
    appointments,
    prescriptions,
    labTestRequests,
  };
}

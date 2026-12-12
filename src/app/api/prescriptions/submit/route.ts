import { NextResponse } from 'next/server';
import prisma from '../../../../lib/dbConnect';
import { authorizeRoleApi } from '@/lib/server-auth';
import { assignedAppointments } from '@/lib/record-access';

class AppointmentUnavailable extends Error {}
class PrescriptionAlreadyExists extends Error {}

export async function POST(request: Request) {
  const { denied, user } = await authorizeRoleApi('DOCTOR');
  if (denied) return denied;
  try {
    const data = await request.json();
    const {
      appointmentId,
      notes,
      diagnosis,
      referralTo,
      referralNotes,
      followUp,
      advice,
      medicines,
      tests,
    } = data;

    const apptId = Number(appointmentId);
    if (!Number.isSafeInteger(apptId) || apptId < 1) {
      return NextResponse.json(
        { success: false, error: 'An appointment is required.' },
        { status: 400 }
      );
    }

    // Wrap everything in a Prisma transaction
    const result = await prisma.$transaction(async (tx) => {
      const appointmentRecord = await tx.appointment.findUnique({
        where: { id: apptId, status: { notIn: ['CANCELLED', 'NO_SHOW'] }, AND: [assignedAppointments(user.id)] },
        select: { patientId: true, doctorId: true },
      });
      if (!appointmentRecord?.doctorId) throw new AppointmentUnavailable();
      const docId = appointmentRecord.doctorId;

      // The appointment is the source of truth for the patient. Older
      // appointments may predate automatic patient linking, so repair those
      // records atomically before issuing the prescription.
      let patId = appointmentRecord.patientId;
      if (patId === null) {
        const patient = await tx.patient.create({ data: {} });
        patId = patient.id;
        await tx.appointment.update({
          where: { id: apptId },
          data: { patientId: patId },
        });
      }

      // Validate patient exists if we have one
      if (patId !== null) {
        const patientExists = await tx.patient.findUnique({ where: { id: patId } });
        if (!patientExists) {
          throw new Error(`Patient with ID ${patId} does not exist.`);
        }
      }

      // Guard against duplicate — each appointment can only have one prescription
      const existingPrescription = await tx.prescription.findUnique({ where: { appointmentId: apptId } });
      if (existingPrescription) {
        throw new PrescriptionAlreadyExists();
      }

      // 1. Save the Prescription record
      const prescription = await tx.prescription.create({
        data: {
          appointmentId: apptId,
          doctorId: docId,
          patientId: patId as number,
          notes: notes ?? null,
          diagnosis: diagnosis ?? null,
          referralTo: referralTo ?? null,
          referralNotes: referralNotes ?? null,
          followUp: followUp ?? null,
          advice: advice ?? null,
          status: 'PENDING',
        },
      });

      // 2. Save PrescriptionMedicine rows & auto-create MedicineRequest if unavailable
      if (medicines && Array.isArray(medicines)) {
        for (const med of medicines) {
          await tx.prescriptionMedicine.create({
            data: {
              prescriptionId: prescription.id,
              medicineId: parseInt(med.medicineId, 10),
              dosage: med.dosage,
              frequency: med.frequency,
              duration: med.duration,
              quantity: parseInt(med.quantity, 10),
              route: med.route ?? null,
              mealTiming: med.mealTiming ?? null,
              instructions: med.instructions ?? null,
            },
          });

          // Auto-request for OUT_OF_STOCK or DISCONTINUED medicine
          const medicineData = await tx.medicine.findUnique({
            where: { id: parseInt(med.medicineId, 10) },
          });
          if (
            medicineData &&
            (medicineData.status === 'OUT_OF_STOCK' || medicineData.status === 'DISCONTINUED')
          ) {
            await tx.medicineRequest.create({
              data: {
                medicineName: medicineData.medicineName,
                requestedByDoctor: docId,
                patientId: patId as number,
                appointmentId: apptId,
                status: 'PENDING',
              },
            });
          }
        }
      }

      // 3. Save selected Tests, create LabTestRequests, & auto-create TestRequest if unavailable
      if (tests && Array.isArray(tests)) {
        const createdLabTestIds = new Set<number>();

        for (const testItem of tests) {
          let testId = testItem.testId ? parseInt(testItem.testId, 10) : null;
          let testData = null;

          if (testId) {
            testData = await tx.test.findUnique({
              where: { id: testId },
            });
          } else if (testItem.customName) {
            testData = await tx.test.create({
              data: {
                testName: testItem.customName,
                category: 'Custom',
                status: 'AVAILABLE'
              }
            });
            testId = testData.id;
          }

          if (!testData || !testId) {
            throw new Error(`Invalid test item.`);
          }

          if (createdLabTestIds.has(testId)) {
            continue;
          }
          createdLabTestIds.add(testId);

          await tx.prescriptionTest.create({
            data: {
              prescriptionId: prescription.id,
              testId,
              instructions: testItem.instructions ?? null,
            },
          });

          const existingLabTestRequest = await tx.labTestRequest.findFirst({
            where: {
              prescriptionId: prescription.id,
              testName: testData.testName,
            },
          });

          if (!existingLabTestRequest && patId !== null) {
            const labTestTemplate = testData.laboratoryTestId ? await tx.laboratoryTest.findUnique({
              where: { id: testData.laboratoryTestId },
              include: { parameters: { where: { retired: false }, orderBy: { displayOrder: 'asc' } }, discountRules: { orderBy: { percent: 'asc' } } },
            }) : null;
            await tx.labTestRequest.create({
              data: {
                prescriptionId: prescription.id,
                patientId: patId,
                doctorId: docId,
                testName: testData.testName,
                priority: 'ROUTINE',
                notes: testItem.instructions ?? null,
                status: 'PENDING',
                laboratoryTestId: labTestTemplate?.id,
                templateSnapshot: labTestTemplate ? JSON.stringify(labTestTemplate) : null,
                basePriceAtRequest: labTestTemplate?.basePrice ?? testData.price ?? null,
              },
            });
          }

          // Auto-request for NOT_AVAILABLE test
          if (testData.status === 'NOT_AVAILABLE') {
            await tx.testRequest.create({
              data: {
                testName: testData.testName,
                doctorId: docId,
                patientId: patId,
                appointmentId: apptId,
                status: 'PENDING',
              },
            });
          }
        }
      }

      return prescription;
    });

    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    if (error instanceof AppointmentUnavailable) {
      return NextResponse.json({ success: false, error: 'Appointment not found.' }, { status: 404 });
    }
    if (error instanceof PrescriptionAlreadyExists) {
      return NextResponse.json({ success: false, error: 'This appointment already has a prescription.' }, { status: 409 });
    }
    console.error('[SubmitPrescription] Failed to submit prescription:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to submit prescription.' },
      { status: 500 }
    );
  }
}

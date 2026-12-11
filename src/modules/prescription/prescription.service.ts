import prisma from '../../lib/dbConnect';
import type { Prisma } from '@prisma/client';

// ---------------------------------------------------------------------------
// Get a full prescription by ID (all nested relations for the preview page)
// ---------------------------------------------------------------------------
export const getPrescriptionById = async (id: number, scope: Prisma.PrescriptionWhereInput) => {
  try {
    const prescription = await prisma.prescription.findUnique({
      where: { id, AND: [scope] },
      include: {
        appointment: true,
        doctor: true,
        patient: true,
        medicines: {
          include: {
            medicine: true,
          },
          orderBy: { id: 'asc' },
        },
        tests: {
          include: {
            test: true,
          },
          orderBy: { id: 'asc' },
        },
      },
    });
    return prescription;
  } catch (error) {
    console.error(`[PrescriptionService] getPrescriptionById(${id}) error:`, error);
    throw new Error('Failed to fetch prescription');
  }
};

// ---------------------------------------------------------------------------
// List all prescriptions (lightweight — for listings)
// ---------------------------------------------------------------------------
export const getAllPrescriptions = async () => {
  try {
    const prescriptions = await prisma.prescription.findMany({
      include: {
        appointment: true,
        doctor: true,
        patient: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    return prescriptions;
  } catch (error) {
    console.error('[PrescriptionService] getAllPrescriptions error:', error);
    throw new Error('Failed to fetch prescriptions');
  }
};

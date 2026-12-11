// Full prescription type with all nested relations (returned by getPrescriptionById)
export interface PrescriptionMedicineDetail {
  id: number;
  prescriptionId: number;
  medicineId: number;
  dosage: string;
  frequency: string;
  duration: string;
  quantity: number;
  route: string | null;
  mealTiming: string | null;
  instructions: string | null;
  medicine: {
    id: number;
    medicineName: string;
    genericName: string | null;
    strength: string;
    dosageForm: string;
    manufacturer: string | null;
    status: string;
  };
}

export interface PrescriptionTestDetail {
  id: number;
  prescriptionId: number;
  testId: number;
  instructions: string | null;
  test: {
    id: number;
    testName: string;
    category: string;
    status: string;
  };
}

export interface PrescriptionAppointment {
  id: number;
  firstName: string;
  lastName: string;
  phone: string;
  age: number;
  gender: string;
  cnic: string | null;
  appointmentType: string;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface PrescriptionDoctor {
  id: number;
  name: string | null;
  qualification: string | null;
  specialization: string | null;
  pmcNumber: string | null;
  department: string | null;
}

export interface PrescriptionPatient {
  id: number;
}

export interface FullPrescription {
  id: number;
  appointmentId: number;
  doctorId: number;
  patientId: number;
  notes: string | null;
  diagnosis: string | null;
  referralTo: string | null;
  referralNotes: string | null;
  followUp: string | null;
  advice: string | null;
  status: string;
  createdAt: Date | string;
  updatedAt: Date | string;
  appointment: PrescriptionAppointment;
  doctor: PrescriptionDoctor;
  patient: PrescriptionPatient;
  medicines: PrescriptionMedicineDetail[];
  tests: PrescriptionTestDetail[];
}

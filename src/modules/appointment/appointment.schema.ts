import { z } from 'zod';
import { scheduleSchema } from './scheduling';

export const createAppointmentSchema = scheduleSchema.extend({
  firstName: z.string().min(1, "First name is required"),
  lastName: z.string().min(1, "Last name is required"),
  phone: z.string().min(1, "Phone is required"),
  age: z.number().int().min(0, "Age must be at least 0").max(120, "Age must be at most 120"),
  appointmentType: z.string().min(1, "Appointment type is required"),
  gender: z.string().min(1, "Gender is required"),
  paymentMethod: z.string().min(1, "Payment method is required"),
  patientId: z.number().int().positive().optional(),
  cnic: z.string().optional(),
  location: z.string().optional(),
  paymentScreenshot: z.string().optional(),
  smsReminders: z.boolean().optional(),
});

export const updateAppointmentSchema = createAppointmentSchema.partial();

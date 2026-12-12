import React from "react";
import { assertPermission } from "@/lib/server-auth";
import { P } from "@/lib/permissions";
import { getAllAppointments } from "@/modules/appointment/appointment.queries";
import prisma from '@/lib/dbConnect';
import AppointmentActions from '@/components/appointment/AppointmentActions';
import Link from 'next/link';

export default async function ReceptionAppointmentsPage() {
  await assertPermission(P.appointment.read);

  const [appointments, doctors] = await Promise.all([
    getAllAppointments(),
    prisma.doctor.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
  ]);

  return (
    <div className="p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <header>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">All Appointments</h1>
          <p className="text-gray-600 dark:text-gray-400 mt-1">
            All appointments across all doctors.
          </p>
        </header>

        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
          <div className="p-6 border-b border-gray-200 dark:border-gray-700">
            <h2 className="text-base font-semibold text-gray-900 dark:text-white">
              {appointments.length} appointment{appointments.length !== 1 ? "s" : ""} total
            </h2>
          </div>
          {appointments.length === 0 ? (
            <div className="p-12 flex flex-col items-center justify-center text-center gap-3">
              <svg className="w-10 h-10 text-gray-300 dark:text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              <p className="text-gray-500 dark:text-gray-400 font-medium">No appointments found.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-gray-500 dark:text-gray-400">
                <thead className="text-xs text-gray-700 uppercase bg-gray-50 dark:bg-gray-700 dark:text-gray-400 border-b border-gray-200 dark:border-gray-700">
                  <tr>
                    <th scope="col" className="px-6 py-4 font-medium">Date</th>
                    <th scope="col" className="px-6 py-4 font-medium">Time</th>
                    <th scope="col" className="px-6 py-4 font-medium">Patient</th>
                    <th scope="col" className="px-6 py-4 font-medium">Doctor</th>
                    <th scope="col" className="px-6 py-4 font-medium">Price</th>
                    <th scope="col" className="px-6 py-4 font-medium">Status</th>
                    <th scope="col" className="px-6 py-4 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {appointments.map((appointment) => {
                    const patient = appointment.patient as { firstName?: string; lastName?: string } | null;
                    const patientName = patient?.firstName
                      ? `${patient.firstName} ${patient.lastName ?? ""}`.trim()
                      : `${appointment.firstName ?? ""} ${appointment.lastName ?? ""}`.trim() || "-";

                    return (
                    <tr
                      key={appointment.id}
                      className="bg-white dark:bg-gray-800 border-b border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
                    >
                      <td className="px-6 py-4 whitespace-nowrap text-gray-700 dark:text-gray-300">
                        {appointment.appointmentDate
                          ? new Date(appointment.appointmentDate).toLocaleDateString()
                          : new Date(appointment.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap font-medium text-gray-900 dark:text-white">
                        {appointment.appointmentTime || "-"}
                      </td>
                      <td className="px-6 py-4 font-medium text-gray-900 dark:text-white">
                        {patientName} <span className="text-xs font-normal">#{appointment.id}</span>
                      </td>
                      <td className="px-6 py-4 text-gray-700 dark:text-gray-300">
                        {appointment.doctor?.name || "-"}
                      </td>
                      <td className="px-6 py-4 font-bold text-gray-700 dark:text-gray-300">
                        Rs {appointment.fee ?? 0}
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          appointment.status === "SCHEDULED"
                            ? "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400"
                            : appointment.status === "COMPLETED"
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400"
                            : "bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300"
                        }`}>
                          {appointment.status}
                        </span>
                      </td>
                      <td className="space-y-2 px-6 py-4"><Link className="text-blue-700 dark:text-blue-300" href={`/billing?appointmentId=${appointment.id}`}>Billing</Link><AppointmentActions visit={appointment} doctors={doctors} /></td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

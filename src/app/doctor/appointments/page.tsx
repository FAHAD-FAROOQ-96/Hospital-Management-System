import React from "react";
import { requireDoctor } from "@/lib/server-auth";
import { getAllAppointmentsForDoctor, getDoctorByUserId } from "@/modules/appointment/appointment.queries";
import AppointmentsTable from "@/components/doctor/AppointmentsTable";

export default async function DoctorAppointmentsPage() {
  const { user } = await requireDoctor();
  const doctor = await getDoctorByUserId(user.id);
  const appointments = doctor ? await getAllAppointmentsForDoctor(doctor.id) : [];

  return (
    <div className="p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <header>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">All Appointments</h1>
          <p className="text-gray-600 dark:text-gray-400 mt-1">
            Appointments assigned to you.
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
            <AppointmentsTable appointments={appointments} showDate={true} showDoctor={true} />
          )}
        </div>
      </div>
    </div>
  );
}

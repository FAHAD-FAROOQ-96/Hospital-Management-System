import React from "react";
import Link from "next/link";
import { assertPermission, getSession } from "@/lib/server-auth";
import { P } from "@/lib/permissions";
import {
  getTodayAppointmentsForDoctor,
  ensureDoctorProfileForUser,
} from "@/modules/appointment/appointment.queries";
import AppointmentsTable from "@/components/doctor/AppointmentsTable";

export default async function DoctorDashboard() {
  await assertPermission(P.appointment.read);

  const session = await getSession();
  if (!session?.user) return null;

  const doctor = await ensureDoctorProfileForUser(session.user.id, session.user.name);

  let appointments: any[] = [];
  if (doctor) {
    appointments = await getTodayAppointmentsForDoctor(doctor.id);
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-8">
      <div className="max-w-7xl mx-auto space-y-6">

        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
              Welcome, {session.user.name || "Doctor"}
            </h1>
            <p className="text-gray-600 dark:text-gray-400 mt-1">
              Here&apos;s your schedule for today.
            </p>
          </div>
          <Link
            href="/doctor/appointments"
            className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl shadow-sm transition-colors"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            View Today&apos;s Appointments
          </Link>
        </header>

        {/* No doctor profile warning */}
        {!doctor && (
          <div className="flex items-start gap-4 p-5 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700 rounded-xl">
            <svg className="w-6 h-6 text-amber-500 mt-0.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            </svg>
            <div>
              <p className="font-semibold text-amber-800 dark:text-amber-300">Doctor profile not linked</p>
              <p className="text-sm text-amber-700 dark:text-amber-400 mt-1">
                Your account does not have a linked Doctor profile. Ask an administrator to create your employee record with the <strong>DOCTOR</strong> role so your appointments can appear here.
              </p>
            </div>
          </div>
        )}

        {/* Today's Appointments Card */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
          <div className="p-6 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
            <div>
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Today&apos;s Appointments</h2>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                {appointments.length} appointment{appointments.length !== 1 ? "s" : ""} today
              </p>
            </div>
            <Link href="/doctor/appointments" className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:text-blue-500">
              View All →
            </Link>
          </div>

          {appointments.length === 0 ? (
            <div className="p-12 flex flex-col items-center justify-center text-center gap-3">
              <svg className="w-10 h-10 text-gray-300 dark:text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              <p className="text-gray-500 dark:text-gray-400 font-medium">No appointments scheduled today.</p>
              <p className="text-sm text-gray-400 dark:text-gray-500">
                {doctor
                  ? "You have no appointments assigned for today."
                  : "Link your doctor profile first to see appointments here."}
              </p>
            </div>
          ) : (
            <AppointmentsTable appointments={appointments} showDate={false} />
          )}
        </div>
      </div>
    </div>
  );
}

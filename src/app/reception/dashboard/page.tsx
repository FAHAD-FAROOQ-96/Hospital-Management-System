import React from "react";
import Link from "next/link";
import { assertPermission } from "@/lib/server-auth";
import { P } from "@/lib/permissions";
import { getAllTodayAppointments } from "@/modules/appointment/appointment.queries";

export default async function ReceptionDashboard() {
  await assertPermission(P.appointment.read);
  
  const appointments = await getAllTodayAppointments();

  return (
    <div className="hms-overview">
      <div className="max-w-7xl mx-auto space-y-8">
        <header className="hms-workspace-header flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
              Reception Dashboard
            </h1>
            <p className="text-gray-600 dark:text-gray-400 mt-2">
              Today&apos;s appointments and check-ins.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <Link
              href="/reception/appointments"
              className="inline-flex items-center gap-2 px-6 py-3 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 text-sm font-semibold rounded-xl shadow-sm transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              All appointments
            </Link>
            <Link
              href="/appointments/new"
              className="inline-flex items-center gap-2 px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl shadow-sm transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              Book appointment
            </Link>
          </div>
        </header>

        <section className="hms-metrics" aria-label="Today’s reception summary">
          {[
            ['Scheduled', appointments.filter(row => row.status === 'SCHEDULED').length],
            ['Checked in', appointments.filter(row => row.status === 'CHECKED_IN').length],
            ['Completed', appointments.filter(row => row.status === 'COMPLETED').length],
          ].map(([label, count]) => <div key={label} className="hms-metric"><span>{label}</span><strong>{count}</strong></div>)}
        </section>

        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
          <div className="p-6 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Today&apos;s appointments</h2>
            <Link href="/reception/appointments" className="text-sm font-medium text-emerald-600 dark:text-emerald-400 hover:text-emerald-500">
              View All &rarr;
            </Link>
          </div>
          {appointments.length === 0 ? (
            <div className="p-8 text-center text-gray-500 dark:text-gray-400">
              No appointments scheduled today.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-gray-500 dark:text-gray-400">
                <thead className="text-xs text-gray-700 uppercase bg-gray-50 dark:bg-gray-700 dark:text-gray-400 border-b border-gray-200 dark:border-gray-700">
                  <tr>
                    <th scope="col" className="px-6 py-4 font-medium">Time</th>
                    <th scope="col" className="px-6 py-4 font-medium">Patient</th>
                    <th scope="col" className="px-6 py-4 font-medium">Doctor</th>
                    <th scope="col" className="px-6 py-4 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {appointments.map((appointment) => {
                    const patient = appointment.patient as { firstName?: string; lastName?: string } | null;
                    const patientName = patient?.firstName
                      ? `${patient.firstName} ${patient.lastName ?? ""}`.trim()
                      : `${appointment.firstName ?? ""} ${appointment.lastName ?? ""}`.trim() || "-";

                    return (
                    <tr key={appointment.id} className="bg-white dark:bg-gray-800 border-b border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap font-medium text-gray-900 dark:text-white">
                        {appointment.appointmentTime || "-"}
                      </td>
                      <td className="px-6 py-4 font-medium text-gray-900 dark:text-white">
                        {patientName}
                      </td>
                      <td className="px-6 py-4 text-gray-700 dark:text-gray-300">
                        {appointment.doctor?.name || "-"}
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          appointment.status === 'SCHEDULED' ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400' :
                          appointment.status === 'COMPLETED' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400' :
                          'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300'
                        }`}>
                          {appointment.status}
                        </span>
                      </td>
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

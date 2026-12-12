import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireDoctor } from "@/lib/server-auth";
import { assignedAppointments } from "@/lib/record-access";
import prisma from "@/lib/dbConnect";

export default async function AppointmentPatientPage(props: {
  params: Promise<{ appointmentId: string }>;
}) {
  const { user } = await requireDoctor();

  const params = await props.params;
  const appointmentId = parseInt(params.appointmentId, 10);
  if (isNaN(appointmentId)) notFound();

  // Fetch the appointment with all related data
  const appointment = await prisma.appointment.findUnique({
    where: { id: appointmentId, AND: [assignedAppointments(user.id)] },
    include: {
      doctor: true,
      prescription: {
        include: {
          medicines: { include: { medicine: true } },
          tests: { include: { test: true } },
        },
      },
    },
  });

  if (!appointment) notFound();

  const allAppointments = appointment.patientId === null ? [appointment] : await prisma.appointment.findMany({
    where: { patientId: appointment.patientId, ...assignedAppointments(user.id) },
    orderBy: [{ appointmentDate: "desc" }, { createdAt: "desc" }],
    include: { doctor: true },
  });

  const patientName = `${appointment.firstName} ${appointment.lastName}`;

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 pb-12">
      {/* Header */}
      <div className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-8 py-6">
        <div className="max-w-5xl mx-auto">
          <div className="flex items-center gap-3 text-sm text-gray-500 dark:text-gray-400 mb-4">
            <Link
              href="/doctor/appointments"
              className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
            >
              Appointments
            </Link>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
            <span className="text-gray-900 dark:text-gray-100">Patient View</span>
          </div>

          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-gray-900 dark:text-white flex items-center gap-3">
                {patientName}
                <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400">
                  Walk-in Patient
                </span>
              </h1>
              <div className="mt-2 flex flex-wrap gap-4 text-blue-700 underline">
                {appointment.patientId && <Link href={`/outpatient/encounters/${appointmentId}`}>Clinical record</Link>}
                <Link href={`/radiology?appointmentId=${appointmentId}`}>Order imaging</Link>
                <Link href={`/theatre?appointmentId=${appointmentId}`}>Theatre cases</Link>
                {appointment.patientId && <Link href={`/maternity?appointmentId=${appointmentId}`}>Maternity care</Link>}
                {appointment.patientId && <Link href={`/blood-bank?appointmentId=${appointmentId}`}>Transfusion requests</Link>}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-gray-600 dark:text-gray-400">
                <div className="flex items-center gap-1.5">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                  {appointment.age} years • {appointment.gender}
                </div>
                <div className="flex items-center gap-1.5">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                  </svg>
                  {appointment.phone}
                </div>
                {appointment.cnic && (
                  <div className="flex items-center gap-1.5">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2" />
                    </svg>
                    {appointment.cnic}
                  </div>
                )}
              </div>
            </div>
            <Link
              href={`/prescriptions/new?appointmentId=${appointment.id}`}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl shadow-sm transition-colors shrink-0"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              Write Prescription
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-8 mt-8 space-y-6">

        {/* Current Appointment Details */}
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700">
            <h2 className="font-semibold text-gray-900 dark:text-white">Current Appointment</h2>
          </div>
          <div className="p-6 grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <p className="text-xs text-gray-500 dark:text-gray-400 uppercase font-medium mb-1">Date</p>
              <p className="text-gray-900 dark:text-white font-medium">
                {appointment.appointmentDate
                  ? new Date(appointment.appointmentDate).toLocaleDateString()
                  : new Date(appointment.createdAt).toLocaleDateString()}
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-500 dark:text-gray-400 uppercase font-medium mb-1">Time</p>
              <p className="text-gray-900 dark:text-white font-medium">{appointment.appointmentTime || "—"}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500 dark:text-gray-400 uppercase font-medium mb-1">Type</p>
              <p className="text-gray-900 dark:text-white font-medium">{appointment.appointmentType}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500 dark:text-gray-400 uppercase font-medium mb-1">Status</p>
              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                appointment.status === "SCHEDULED"
                  ? "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400"
                  : appointment.status === "COMPLETED"
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400"
                  : "bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300"
              }`}>
                {appointment.status}
              </span>
            </div>
            {appointment.reason && (
              <div className="col-span-2 md:col-span-4">
                <p className="text-xs text-gray-500 dark:text-gray-400 uppercase font-medium mb-1">Reason</p>
                <p className="text-gray-700 dark:text-gray-300">{appointment.reason}</p>
              </div>
            )}
            {appointment.notes && (
              <div className="col-span-2 md:col-span-4">
                <p className="text-xs text-gray-500 dark:text-gray-400 uppercase font-medium mb-1">Notes</p>
                <p className="text-gray-700 dark:text-gray-300">{appointment.notes}</p>
              </div>
            )}
          </div>
        </div>

        {/* Prescription (if any) */}
        {appointment.prescription && (
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
              <h2 className="font-semibold text-gray-900 dark:text-white">Prescription</h2>
              <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300">
                {appointment.prescription.status}
              </span>
            </div>
            <div className="p-6 space-y-4">
              {appointment.prescription.diagnosis && (
                <div>
                  <p className="text-xs font-semibold text-gray-500 uppercase mb-1">Diagnosis</p>
                  <p className="text-gray-800 dark:text-gray-200">{appointment.prescription.diagnosis}</p>
                </div>
              )}
              {appointment.prescription.medicines.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Medicines</p>
                  <ul className="space-y-2">
                    {appointment.prescription.medicines.map((m) => (
                      <li key={m.id} className="text-sm flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 p-2 bg-gray-50 dark:bg-gray-900 rounded-md">
                        <span className="font-medium text-gray-900 dark:text-white">{m.medicine?.medicineName || "Unknown"}</span>
                        <span className="text-gray-500">{m.dosage} • {m.frequency} • {m.duration}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        )}

        {/* All visits by same phone */}
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700">
            <h2 className="font-semibold text-gray-900 dark:text-white">
              All Visits ({allAppointments.length})
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">All appointments with phone {appointment.phone}</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-gray-500 dark:text-gray-400">
              <thead className="text-xs text-gray-700 uppercase bg-gray-50 dark:bg-gray-700 dark:text-gray-400 border-b border-gray-200 dark:border-gray-700">
                <tr>
                  <th className="px-6 py-3">Date</th>
                  <th className="px-6 py-3">Doctor</th>
                  <th className="px-6 py-3">Type</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3">Reason</th>
                </tr>
              </thead>
              <tbody>
                {allAppointments.map((a) => (
                  <tr
                    key={a.id}
                    className={`border-b border-gray-100 dark:border-gray-700 ${
                      a.id === appointmentId
                        ? "bg-blue-50 dark:bg-blue-900/10"
                        : "bg-white dark:bg-gray-800"
                    }`}
                  >
                    <td className="px-6 py-3 whitespace-nowrap">
                      {a.appointmentDate
                        ? new Date(a.appointmentDate).toLocaleDateString()
                        : new Date(a.createdAt).toLocaleDateString()}
                      {a.id === appointmentId && (
                        <span className="ml-2 text-xs text-blue-600 dark:text-blue-400 font-medium">(current)</span>
                      )}
                    </td>
                    <td className="px-6 py-3">{a.doctor?.name || "—"}</td>
                    <td className="px-6 py-3">{a.appointmentType}</td>
                    <td className="px-6 py-3">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                        a.status === "SCHEDULED"
                          ? "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400"
                          : a.status === "COMPLETED"
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400"
                          : "bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300"
                      }`}>
                        {a.status}
                      </span>
                    </td>
                    <td className="px-6 py-3 max-w-xs truncate">{a.reason || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

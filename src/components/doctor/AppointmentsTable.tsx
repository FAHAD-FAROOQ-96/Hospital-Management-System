"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import AppointmentActions from '@/components/appointment/AppointmentActions';

type Appointment = {
  id: number;
  appointmentDate?: string | Date | null;
  appointmentTime?: string | null;
  createdAt: string | Date;
  status: string;
  reason?: string | null;
  phone?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  patientId?: number | null;
  patient?: {
    id?: number;
    firstName?: string | null;
    lastName?: string | null;
  } | null;
  doctor?: { name?: string | null } | null;
  appointmentType?: string | null;
};

type Props = {
  appointments: Appointment[];
  showDate?: boolean;
  showDoctor?: boolean;
};

function StatusBadge({ status }: { status: string }) {
  const colors =
    status === "SCHEDULED"
      ? "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400"
      : status === "COMPLETED"
      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400"
      : status === "CANCELLED"
      ? "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400"
      : "bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300";

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${colors}`}
    >
      {status}
    </span>
  );
}

export default function AppointmentsTable({
  appointments,
  showDate = true,
  showDoctor = false,
}: Props) {
  const router = useRouter();

  const handleRowClick = (appointment: Appointment) => {
    if (appointment.patientId) {
      router.push(`/doctor/patients/${appointment.patientId}/history`);
    } else {
      // No linked patient record — show appointment-based view
      router.push(`/doctor/appointments/${appointment.id}/patient`);
    }
  };


  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm text-gray-500 dark:text-gray-400">
        <thead className="text-xs text-gray-700 uppercase bg-gray-50 dark:bg-gray-700 dark:text-gray-400 border-b border-gray-200 dark:border-gray-700">
          <tr>
            {showDate && (
              <th scope="col" className="px-6 py-4 font-medium">
                Date
              </th>
            )}
            <th scope="col" className="px-6 py-4 font-medium">
              Time
            </th>
            <th scope="col" className="px-6 py-4 font-medium">
              Patient Name
            </th>
            <th scope="col" className="px-6 py-4 font-medium">
              Phone
            </th>
            {showDoctor && (
              <th scope="col" className="px-6 py-4 font-medium">
                Doctor
              </th>
            )}
            <th scope="col" className="px-6 py-4 font-medium">
              Status
            </th>
            <th scope="col" className="px-6 py-4 font-medium">
              Reason
            </th>
          </tr>
        </thead>
        <tbody>
          {appointments.map((appointment) => {
            const patientName = appointment.patient?.firstName
              ? `${appointment.patient.firstName} ${appointment.patient.lastName}`
              : `${appointment.firstName ?? ""} ${appointment.lastName ?? ""}`.trim();

            const isLinked = !!appointment.patientId;

            return (
              <tr
                key={appointment.id}
                onClick={() => handleRowClick(appointment)}
                className="border-b border-gray-100 dark:border-gray-700 transition-all bg-white dark:bg-gray-800 cursor-pointer hover:bg-blue-50 dark:hover:bg-blue-900/10"
                title={`View ${patientName}'s appointment`}
              >
                {showDate && (
                  <td className="px-6 py-4 whitespace-nowrap text-gray-700 dark:text-gray-300">
                    {appointment.appointmentDate
                      ? new Date(appointment.appointmentDate).toLocaleDateString()
                      : new Date(appointment.createdAt).toLocaleDateString()}
                  </td>
                )}
                <td className="px-6 py-4 whitespace-nowrap font-medium text-gray-900 dark:text-white">
                  {appointment.appointmentTime || "-"}
                </td>
                <td className="px-6 py-4 font-medium">
                  <span className={isLinked ? "text-blue-600 dark:text-blue-400" : "text-gray-900 dark:text-white"}>
                    {patientName || "-"}
                  </span>
                  <svg
                    className="inline-block ml-1.5 w-3 h-3 text-gray-400 dark:text-gray-500 opacity-70"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </td>
                <td className="px-6 py-4">{appointment.phone || "-"}</td>
                {showDoctor && (
                  <td className="px-6 py-4 text-gray-700 dark:text-gray-300">
                    {appointment.doctor?.name || "-"}
                  </td>
                )}
                <td className="px-6 py-4">
                  <StatusBadge status={appointment.status} />
                  <AppointmentActions doctorView visit={appointment} />
                  {isLinked && <Link href={`/outpatient/encounters/${appointment.id}`} onClick={event => event.stopPropagation()} className="mt-2 block text-blue-700 underline dark:text-blue-400">Clinical record</Link>}
                </td>
                <td
                  className="px-6 py-4 text-gray-600 dark:text-gray-300 max-w-xs truncate"
                  title={appointment.reason || ""}
                >
                  {appointment.reason || "-"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

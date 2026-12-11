import React from "react";
import Link from "next/link";
import { requireReceptionist } from "@/lib/server-auth";
import LogoutButton from "@/components/LogoutButton";

export default async function ReceptionLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireReceptionist();

  return (
    <div className="flex min-h-screen bg-gray-50 dark:bg-gray-900">
      {/* Sidebar */}
      <aside className="w-64 bg-white dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700 flex flex-col">
        <div className="p-6 border-b border-gray-200 dark:border-gray-700">
          <h2 className="text-xl font-bold text-emerald-600 dark:text-emerald-400">Reception Portal</h2>
          <p className="text-sm text-gray-500 mt-1">{session.user.name}</p>
        </div>
        <nav className="flex-1 p-4 space-y-1">
          <Link className="block rounded-lg px-4 py-3 font-medium text-gray-700 dark:text-gray-300" href="/registry">Patient registry</Link>
          <Link className="block rounded-lg px-4 py-3 font-medium text-gray-700 dark:text-gray-300" href="/billing">Billing</Link>
          <Link className="block rounded-lg px-4 py-3 font-medium text-gray-700 dark:text-gray-300" href="/operations/roster">My roster</Link>
          <Link className="block rounded-lg px-4 py-3 font-medium text-gray-700 dark:text-gray-300" href="/operations/incidents">Report an incident</Link>
          <Link className="block rounded-lg px-4 py-3 font-medium text-gray-700 dark:text-gray-300" href="/care">Emergency and inpatient care</Link>
          <Link
            href="/reception/dashboard"
            className="flex items-center px-4 py-3 text-gray-700 dark:text-gray-300 hover:bg-emerald-50 dark:hover:bg-gray-700 hover:text-emerald-600 rounded-lg transition-colors font-medium"
          >
            <svg className="w-5 h-5 mr-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>
            Dashboard
          </Link>
          <Link
            href="/reception/appointments"
            className="flex items-center px-4 py-3 text-gray-700 dark:text-gray-300 hover:bg-emerald-50 dark:hover:bg-gray-700 hover:text-emerald-600 rounded-lg transition-colors font-medium"
          >
            <svg className="w-5 h-5 mr-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
            Appointments
          </Link>
          <Link
            href="/appointments/new"
            className="flex items-center px-4 py-3 text-gray-700 dark:text-gray-300 hover:bg-emerald-50 dark:hover:bg-gray-700 hover:text-emerald-600 rounded-lg transition-colors font-medium"
          >
            <svg className="w-5 h-5 mr-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
            New Appointment
          </Link>
        </nav>
        <div className="p-4 border-t border-gray-200 dark:border-gray-700">
          <LogoutButton />
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-auto">
        {children}
      </main>
    </div>
  );
}

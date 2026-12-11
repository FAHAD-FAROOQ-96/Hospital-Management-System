import React from "react";
import Link from "next/link";
import { requireSuperAdmin } from "@/lib/server-auth";
import prisma from "@/lib/dbConnect";

export default async function SuperAdminDashboard() {
  const session = await requireSuperAdmin();

  const adminCount = await prisma.user.count({
    where: {
      role: "ADMIN",
    },
  });

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-8">
      <div className="max-w-7xl mx-auto space-y-8">
        <header className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
            Welcome, {session.user.name || "Super Admin"}
          </h1>
          <p className="text-gray-600 dark:text-gray-400 mt-2">
            Super Admin Dashboard
          </p>
        </header>
        <nav className="flex flex-wrap gap-4 text-blue-700 dark:text-blue-300">
          <Link href="/registry">Patient registry</Link><Link href="/appointments">Appointments</Link><Link href="/super-admin/doctor-availability">Doctor availability</Link>
        </nav>
        <nav className="flex gap-4 text-blue-700 dark:text-blue-300"><Link href="/pharmacy">Pharmacy</Link><Link href="/billing">Billing</Link><Link href="/radiology">Radiology</Link><Link href="/external-labs">External lab orders</Link><Link href="/billing/payers">Payer claims</Link><Link href="/care">Emergency and inpatient care</Link><Link href="/theatre">Operating theatre</Link><Link href="/blood-bank?view=stock">Blood bank</Link><Link href="/facilities">Facilities</Link><Link href="/facilities/reports">Facility reporting</Link></nav>
        <nav className="flex flex-wrap gap-4 text-blue-700 dark:text-blue-300"><Link href="/operations/procurement">Procurement</Link><Link href="/operations/roster">Roster</Link><Link href="/operations/incidents">Incidents</Link><Link href="/operations/reports">Reports</Link><Link href="/operations/enrollment">Portal enrollment</Link></nav>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-500 dark:text-gray-400">Total Admins</p>
                <p className="text-3xl font-bold text-gray-900 dark:text-white mt-2">{adminCount}</p>
              </div>
              <div className="h-12 w-12 bg-blue-100 dark:bg-blue-900/30 rounded-lg flex items-center justify-center">
                <svg className="w-6 h-6 text-blue-600 dark:text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
              </div>
            </div>
            <div className="mt-6">
              <Link
                href="/super-admin/admins"
                className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:text-blue-500 flex items-center"
              >
                Manage Admins
                <svg className="ml-1 w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

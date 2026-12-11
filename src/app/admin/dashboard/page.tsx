import React from "react";
import { requireAdmin } from "@/lib/server-auth";
import Link from 'next/link';

export default async function AdminDashboard() {
  const session = await requireAdmin();

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-8">
      <div className="max-w-7xl mx-auto space-y-8">
        <header className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
            Welcome, {session.user.name || "Admin"}
          </h1>
          <p className="text-gray-600 dark:text-gray-400 mt-2">
            Admin Dashboard
          </p>
        </header>
        <nav className="flex flex-wrap gap-4 text-blue-700 dark:text-blue-300">
          <Link href="/registry">Patient registry</Link><Link href="/appointments">Appointments</Link><Link href="/admin/doctor-availability">Doctor availability</Link>
        </nav>
        <nav className="flex gap-4 text-blue-700 dark:text-blue-300"><Link href="/pharmacy">Pharmacy</Link><Link href="/billing">Billing</Link><Link href="/radiology">Radiology</Link><Link href="/external-labs">External lab orders</Link><Link href="/billing/payers">Payer claims</Link><Link href="/care">Emergency and inpatient care</Link><Link href="/theatre">Operating theatre</Link><Link href="/blood-bank?view=stock">Blood bank</Link><Link href="/facilities">Facilities</Link><Link href="/facilities/reports">Facility reporting</Link></nav>
        <nav className="flex flex-wrap gap-4 text-blue-700 dark:text-blue-300"><Link href="/operations/procurement">Procurement</Link><Link href="/operations/roster">Roster</Link><Link href="/operations/incidents">Incidents</Link><Link href="/operations/reports">Reports</Link><Link href="/operations/enrollment">Portal enrollment</Link></nav>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 hover:shadow-md transition-shadow">
            <div className="flex items-center gap-4 mb-4">
              <div className="h-12 w-12 bg-blue-100 dark:bg-blue-900/30 rounded-lg flex items-center justify-center">
                <svg className="w-6 h-6 text-blue-600 dark:text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
              </div>
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white">User Management</h2>
            </div>
            <p className="text-gray-500 dark:text-gray-400 text-sm mb-6">View, ban, or invite basic system users and assign roles.</p>
            <a href="/admin/users" className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:text-blue-500 flex items-center">
              Manage Users <svg className="ml-1 w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
            </a>
          </div>

          <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 hover:shadow-md transition-shadow">
            <div className="flex items-center gap-4 mb-4">
              <div className="h-12 w-12 bg-emerald-100 dark:bg-emerald-900/30 rounded-lg flex items-center justify-center">
                <svg className="w-6 h-6 text-emerald-600 dark:text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" /></svg>
              </div>
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Staff Management</h2>
            </div>
            <p className="text-gray-500 dark:text-gray-400 text-sm mb-6">Create comprehensive profiles for Doctors, Nurses, and Receptionists.</p>
            <a href="/admin/employees/new" className="text-sm font-medium text-emerald-600 dark:text-emerald-400 hover:text-emerald-500 flex items-center">
              Create Employee <svg className="ml-1 w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
            </a>
          </div>

          <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 hover:shadow-md transition-shadow">
            <div className="flex items-center gap-4 mb-4">
              <div className="h-12 w-12 bg-purple-100 dark:bg-purple-900/30 rounded-lg flex items-center justify-center">
                <svg className="w-6 h-6 text-purple-600 dark:text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" /></svg>
              </div>
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Laboratory Tests</h2>
            </div>
            <p className="text-gray-500 dark:text-gray-400 text-sm mb-6">Manage lab test templates, base prices, parameters, and discount rules.</p>
            <a href="/lab/tests" className="text-sm font-medium text-purple-600 dark:text-purple-400 hover:text-purple-500 flex items-center">
              Configure Lab Tests <svg className="ml-1 w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
            </a>
          </div>

          <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 hover:shadow-md transition-shadow">
            <div className="flex items-center gap-4 mb-4">
              <div className="h-12 w-12 bg-amber-100 dark:bg-amber-900/30 rounded-lg flex items-center justify-center">
                <svg className="w-6 h-6 text-amber-600 dark:text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>
              </div>
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Financial Reports</h2>
            </div>
            <p className="text-gray-500 dark:text-gray-400 text-sm mb-6">View daily lab test revenue, discounts, and detailed transaction records.</p>
            <a href="/laboratory/reports" className="text-sm font-medium text-amber-600 dark:text-amber-400 hover:text-amber-500 flex items-center">
              View Reports <svg className="ml-1 w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
            </a>
          </div>

          <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 hover:shadow-md transition-shadow">
            <div className="flex items-center gap-4 mb-4">
              <div className="h-12 w-12 bg-rose-100 dark:bg-rose-900/30 rounded-lg flex items-center justify-center">
                <svg className="w-6 h-6 text-rose-600 dark:text-rose-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
              </div>
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Appointment Fees</h2>
            </div>
            <p className="text-gray-500 dark:text-gray-400 text-sm mb-6">Configure base pricing and consultation fees for different appointment types.</p>
            <a href="/admin/appointment-fees" className="text-sm font-medium text-rose-600 dark:text-rose-400 hover:text-rose-500 flex items-center">
              Configure Fees <svg className="ml-1 w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

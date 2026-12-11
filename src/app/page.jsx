import Link from "next/link";
import React from "react";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import LogoutButton from "@/components/LogoutButton";

export default async function HomePage() {
  const session = await auth.api.getSession({
    headers: await headers()
  });

  const features = [
    {
      title: "Patient Management",
      description: "Manage patient records, history, and treatments securely.",
      icon: (
        <svg className="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
      ),
    },
    {
      title: "Doctor Management",
      description: "Schedule doctor availability, shifts, and specializations.",
      icon: (
        <svg className="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
      ),
    },
    {
      title: "Appointment Scheduling",
      description: "Book, modify, and track appointments in real-time.",
      icon: (
        <svg className="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
      ),
    },
    {
      title: "Billing Management",
      description: "Automate invoicing, payments, and financial tracking.",
      icon: (
        <svg className="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2zM10 8.5a.5.5 0 11-1 0 .5.5 0 011 0zm5 5a.5.5 0 11-1 0 .5.5 0 011 0z" /></svg>
      ),
    },
    {
      title: "Pharmacy Management",
      description: "Track inventory, prescriptions, and stock levels effectively.",
      icon: (
        <svg className="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" /></svg>
      ),
    },
    {
      title: "Reports & Analytics",
      description: "Generate insights for hospital operations and finances.",
      icon: (
        <svg className="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>
      ),
    }
  ];

  return (
    <main className="min-h-screen bg-gray-50 text-gray-800">
      {/* Hero Section */}
      <section className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-32 flex flex-col items-center text-center">
          <h1 className="text-4xl md:text-5xl lg:text-6xl font-extrabold text-gray-900 tracking-tight mb-6">
            Hospital Management System
          </h1>
          <p className="text-lg md:text-xl text-gray-600 max-w-3xl mb-10">
            A digital platform for managing patients, doctors, appointments, billing, pharmacy, laboratory records, and hospital operations.
          </p>
          {session ? (
            <div className="flex flex-col items-center gap-6 mt-4">
              <p className="text-xl font-medium text-gray-700">
                Welcome back, <span className="text-blue-600 font-bold">{session.user.name || session.user.email}</span>!
              </p>
              <div className="flex flex-col sm:flex-row gap-4">
                {(session.user.role === "SUPER_ADMIN" || session.user.role === "ADMIN") && (
                  <Link
                    href={session.user.role === "SUPER_ADMIN" ? "/super-admin/dashboard" : "/admin/dashboard"}
                    className="inline-flex items-center justify-center px-8 py-4 text-base font-medium rounded-md text-white bg-emerald-600 hover:bg-emerald-700 shadow-lg hover:shadow-xl transition-all duration-300 transform hover:-translate-y-1"
                  >
                    Dashboard
                  </Link>
                )}
                {session.user.role === "DOCTOR" && (
                  <Link
                    href="/doctor/dashboard"
                    className="inline-flex items-center gap-2 justify-center px-8 py-4 text-base font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 shadow-lg hover:shadow-xl transition-all duration-300 transform hover:-translate-y-1"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    Today&apos;s Appointments
                  </Link>
                )}
                {session.user.role === "RECEPTIONIST" && (
                  <Link
                    href="/reception/dashboard"
                    className="inline-flex items-center gap-2 justify-center px-8 py-4 text-base font-medium rounded-md text-white bg-emerald-600 hover:bg-emerald-700 shadow-lg hover:shadow-xl transition-all duration-300 transform hover:-translate-y-1"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    Today&apos;s Appointments
                  </Link>
                )}
                {session.user.role === "LAB_TECHNICIAN" && (
                  <Link
                    href="/laboratory/tests"
                    className="inline-flex items-center gap-2 justify-center px-8 py-4 text-base font-medium rounded-md text-white bg-cyan-600 hover:bg-cyan-700 shadow-lg hover:shadow-xl transition-all duration-300 transform hover:-translate-y-1"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.154-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
                    </svg>
                    Laboratory Queue
                  </Link>
                )}
                {session.user.role === 'NURSE' && <>
                  <Link className="rounded bg-blue-700 px-4 py-2 text-white" href="/care">Emergency and inpatient care</Link>
                  <Link className="rounded bg-blue-700 px-4 py-2 text-white" href="/outpatient/vitals">Outpatient vitals queue</Link>
                </>}
                {['RADIOLOGIST', 'RADIOLOGY_TECHNICIAN', 'DOCTOR', 'ADMIN', 'SUPER_ADMIN'].includes(session.user.role) && <Link className="rounded bg-blue-700 px-4 py-2 text-white" href="/radiology">Radiology and imaging</Link>}
                {session.user.role === 'PHARMACIST' && <Link className="rounded bg-blue-700 px-4 py-2 text-white" href="/pharmacy">Pharmacy</Link>}
                {['PATIENT', 'user'].includes(session.user.role) && <Link className="rounded bg-blue-700 px-4 py-2 text-white" href="/portal">Patient portal</Link>}
                {session.user.role === 'RECEPTIONIST' && (
                  <Link
                    href="/appointments/new"
                    className="inline-flex items-center justify-center px-8 py-4 text-base font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 shadow-lg hover:shadow-xl transition-all duration-300 transform hover:-translate-y-1"
                  >
                    Set Appointment
                  </Link>
                )}
                {session.user.role === 'DOCTOR' && (
                  <Link
                    href="/prescriptions/new"
                    className="inline-flex items-center justify-center px-8 py-4 text-base font-medium rounded-md text-blue-700 bg-blue-100 hover:bg-blue-200 shadow-lg hover:shadow-xl transition-all duration-300 transform hover:-translate-y-1"
                  >
                    Prescription
                  </Link>
                )}
                <LogoutButton />
              </div>
              {['ADMIN', 'SUPER_ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST', 'LAB_TECHNICIAN', 'PHARMACIST', 'RADIOLOGIST', 'RADIOLOGY_TECHNICIAN'].includes(session.user.role) && <nav className="flex gap-4 text-blue-700"><Link href="/facilities">Facilities</Link><Link href="/operations/roster">Staff roster</Link><Link href="/operations/incidents">Report an incident</Link></nav>}
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row gap-4 mt-4">
              <Link
                href="/login"
                className="inline-flex items-center justify-center px-8 py-4 text-base font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 shadow-lg hover:shadow-xl transition-all duration-300 transform hover:-translate-y-1"
              >
                Log In
              </Link>
              <Link
                href="/signup"
                className="inline-flex items-center justify-center px-8 py-4 text-base font-medium rounded-md text-blue-700 bg-blue-100 hover:bg-blue-200 shadow-lg hover:shadow-xl transition-all duration-300 transform hover:-translate-y-1"
              >
                Sign Up
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* Features Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="text-center mb-16">
          <h2 className="text-3xl font-bold text-gray-900 mb-4">Comprehensive Healthcare Tools</h2>
          <p className="text-gray-600 max-w-2xl mx-auto">
            Everything you need to run a modern, efficient, and patient-centered medical facility.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {features.map((feature, index) => (
            <div 
              key={index}
              className="bg-white rounded-xl p-8 shadow-sm hover:shadow-md border border-gray-100 transition-shadow duration-300"
            >
              <div className="w-14 h-14 bg-blue-50 rounded-lg flex items-center justify-center mb-6">
                {feature.icon}
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-3">{feature.title}</h3>
              <p className="text-gray-600 leading-relaxed">
                {feature.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-gray-900 py-12">
        <div className="max-w-7xl mx-auto px-4 text-center">
          <p className="text-gray-400">© 2026 Hospital Management System. All rights reserved.</p>
        </div>
      </footer>
    </main>
  );
}

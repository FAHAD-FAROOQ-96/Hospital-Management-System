import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireDoctor } from "@/lib/server-auth";
import { getPatientHistory } from "@/modules/patient/patient.queries";
import { clinicalAllergies } from "@/lib/outpatient-clinical";
import prisma from "@/lib/dbConnect";
import { recordRead } from '@/lib/record-audit';

export default async function PatientHistoryPage(props: {
  params: Promise<{ patientId: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { user } = await requireDoctor();

  // Await params for Next 15+ compatibility
  const params = await props.params;
  const searchParams = await props.searchParams;

  const requestedPatientId = Number(params.patientId);
  if (!Number.isSafeInteger(requestedPatientId) || requestedPatientId < 1) {
    notFound();
  }

  const history = await getPatientHistory(requestedPatientId, user.id);
  const currentTab = searchParams.tab || "overview";

  if (!history) notFound();
  const { patientId } = history;
  await recordRead(user, 'PATIENT_HISTORY', patientId);
  const allergies = await prisma.patientAllergy.findMany({
    where: { patientId, resolution: null }, select: clinicalAllergies, orderBy: { id: 'desc' },
  });

  const { demographics, appointments, prescriptions, labTestRequests } = history;

  // Derived Summary Data
  const totalVisits = appointments.length;
  
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const activeMedicines = prescriptions
    .filter(p => p.createdAt >= thirtyDaysAgo)
    .flatMap(p => p.medicines)
    .length; // Count of medicines prescribed in last 30 days

  const pendingTests = labTestRequests.filter(l => l.status === "PENDING" || l.status === "SAMPLE_COLLECTED" || l.status === "IN_PROGRESS").length;
  const completedTests = labTestRequests.filter(l => l.status === "COMPLETED").length;
  const medicationHistory = prescriptions.flatMap((prescription) =>
    prescription.medicines.map((medicine) => ({
      ...medicine,
      prescriptionId: prescription.id,
      prescribedAt: prescription.createdAt,
      isLatestPrescription: prescription.id === prescriptions[0]?.id,
    }))
  );

  // Timeline (Aggregate all events)
  type TimelineEvent = {
    id: string;
    type: "appointment" | "prescription" | "lab";
    date: Date;
    title: string;
    description: string;
    status?: string;
  };

  const timelineEvents: TimelineEvent[] = [];
  
  appointments.forEach(a => {
    timelineEvents.push({
      id: `app-${a.id}`,
      type: "appointment",
      date: a.appointmentDate ? new Date(a.appointmentDate) : new Date(a.createdAt),
      title: `Appointment (${a.appointmentType})`,
      description: a.reason || "No reason provided",
      status: a.status,
    });
  });

  prescriptions.forEach(p => {
    timelineEvents.push({
      id: `rx-${p.id}`,
      type: "prescription",
      date: new Date(p.createdAt),
      title: "Prescription Issued",
      description: `${p.medicines.length} medicine(s), ${p.tests.length} test(s) prescribed.`,
      status: p.status,
    });
  });

  labTestRequests.forEach(l => {
    timelineEvents.push({
      id: `lab-${l.id}`,
      type: "lab",
      date: new Date(l.requestedAt),
      title: `Lab Test: ${l.testName}`,
      description: l.status === "COMPLETED" ? "Results available" : "Pending completion",
      status: l.status,
    });
  });

  // Sort timeline chronologically descending
  timelineEvents.sort((a, b) => b.date.getTime() - a.date.getTime());

  const tabs = [
    { id: "overview", name: "Overview" },
    { id: "appointments", name: "Appointments", count: appointments.length },
    { id: "prescriptions", name: "Prescriptions", count: prescriptions.length },
    { id: "laboratory", name: "Laboratory", count: labTestRequests.length },
    { id: "billing", name: "Billing" },
  ];

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 pb-12">
      {/* Header Section */}
      <div className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-8 py-6">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-center gap-3 text-sm text-gray-500 dark:text-gray-400 mb-4">
            <Link href="/doctor/appointments" className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors">Appointments</Link>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
            <span className="text-gray-900 dark:text-gray-100">Patient History</span>
          </div>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-gray-900 dark:text-white flex items-center gap-3">
                {demographics ? `${demographics.firstName} ${demographics.lastName}` : `Patient #${patientId}`}
                <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400">
                  ID: {patientId}
                </span>
              </h1>
              {demographics && (
                <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-gray-600 dark:text-gray-400">
                  <div className="flex items-center gap-1.5">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
                    {demographics.age} years • {demographics.gender}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" /></svg>
                    {demographics.phone}
                  </div>
                  {demographics.cnic && (
                    <div className="flex items-center gap-1.5">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2" /></svg>
                      {demographics.cnic}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-8 mt-8">
        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          <div className="bg-white dark:bg-gray-800 p-5 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-lg bg-blue-50 dark:bg-blue-900/20 flex items-center justify-center text-blue-600 dark:text-blue-400">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
            </div>
            <div>
              <p className="text-sm font-medium text-gray-500 dark:text-gray-400">Total Visits</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-white">{totalVisits}</p>
            </div>
          </div>
          
          <div className="bg-white dark:bg-gray-800 p-5 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" /></svg>
            </div>
            <div>
              <p className="text-sm font-medium text-gray-500 dark:text-gray-400">Active Medicines</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-white">{activeMedicines}</p>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 p-5 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-lg bg-amber-50 dark:bg-amber-900/20 flex items-center justify-center text-amber-600 dark:text-amber-400">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" /></svg>
            </div>
            <div>
              <p className="text-sm font-medium text-gray-500 dark:text-gray-400">Pending Tests</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-white">{pendingTests}</p>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 p-5 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-lg bg-purple-50 dark:bg-purple-900/20 flex items-center justify-center text-purple-600 dark:text-purple-400">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z" /></svg>
            </div>
            <div>
              <p className="text-sm font-medium text-gray-500 dark:text-gray-400">Completed Tests</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-white">{completedTests}</p>
            </div>
          </div>
        </div>

        <section className="mb-6 rounded border border-slate-200 p-4 text-gray-900 dark:border-slate-700 dark:text-white">
          <h2 className="font-semibold">Active patient allergies</h2>
          {allergies.length === 0 ? <p>No active allergy entries recorded.</p> : <ul className="mt-2 list-disc pl-5">
            {allergies.map(row => <li key={row.id}>{row.substance} · {row.severity.toLowerCase()}{row.reaction ? ` · ${row.reaction}` : ''}</li>)}
          </ul>}
        </section>
        {/* Tabs Navigation */}
        <div className="border-b border-gray-200 dark:border-gray-700 mb-6">
          <nav className="-mb-px flex space-x-8 overflow-x-auto" aria-label="Tabs">
            {tabs.map((tab) => {
              const isActive = currentTab === tab.id;
              return (
                <Link
                  key={tab.id}
                  href={`/doctor/patients/${patientId}/history?tab=${tab.id}`}
                  className={`
                    whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm transition-colors
                    ${isActive 
                      ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 dark:text-gray-400 dark:hover:text-gray-300'}
                  `}
                >
                  {tab.name}
                  {tab.count !== undefined && (
                    <span className={`ml-2 py-0.5 px-2.5 rounded-full text-xs ${isActive ? 'bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400' : 'bg-gray-100 text-gray-900 dark:bg-gray-800 dark:text-gray-300'}`}>
                      {tab.count}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Tab Content */}
        <div className="bg-white dark:bg-gray-800 shadow-sm rounded-xl border border-gray-200 dark:border-gray-700 p-6 min-h-[400px]">
          
          {/* Overview Tab */}
          {currentTab === "overview" && (
            <div>
              <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-6">Patient Timeline</h2>
              {timelineEvents.length === 0 ? (
                <div className="text-center py-12 text-gray-500 dark:text-gray-400">
                  <svg className="w-12 h-12 mx-auto text-gray-300 dark:text-gray-600 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                  <p>No historical events found for this patient.</p>
                </div>
              ) : (
                <div className="relative border-l border-gray-200 dark:border-gray-700 ml-4 space-y-8">
                  {timelineEvents.map((event, idx) => (
                    <div key={`${event.id}-${idx}`} className="relative pl-8">
                      <span className={`absolute -left-3.5 flex items-center justify-center w-7 h-7 rounded-full ring-8 ring-white dark:ring-gray-800 ${
                        event.type === 'appointment' ? 'bg-blue-100 text-blue-600' :
                        event.type === 'prescription' ? 'bg-emerald-100 text-emerald-600' :
                        'bg-purple-100 text-purple-600'
                      }`}>
                        {event.type === 'appointment' && <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>}
                        {event.type === 'prescription' && <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" /></svg>}
                        {event.type === 'lab' && <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" /></svg>}
                      </span>
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-1">
                        <h3 className="text-base font-semibold text-gray-900 dark:text-white">{event.title}</h3>
                        <time className="mb-1 text-sm font-normal leading-none text-gray-400 sm:mb-0">
                          {event.date.toLocaleDateString()} {event.date.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                        </time>
                      </div>
                      <p className="mb-2 text-sm font-normal text-gray-500 dark:text-gray-400">{event.description}</p>
                      {event.status && (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300">
                          {event.status}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Appointments Tab */}
          {currentTab === "appointments" && (
            <div>
               <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-6">Appointments History</h2>
               {appointments.length === 0 ? (
                 <p className="text-gray-500 dark:text-gray-400">No appointments found.</p>
               ) : (
                 <div className="overflow-x-auto">
                   <table className="w-full text-left text-sm text-gray-500 dark:text-gray-400">
                      <thead className="text-xs text-gray-700 uppercase bg-gray-50 dark:bg-gray-700 dark:text-gray-400 border-b border-gray-200 dark:border-gray-700">
                        <tr>
                          <th className="px-4 py-3">Date</th>
                          <th className="px-4 py-3">Doctor</th>
                          <th className="px-4 py-3">Type</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Reason</th>
                          <th className="px-4 py-3">Lab Report</th>
                          <th className="px-4 py-3">Clinical record</th>
                        </tr>
                      </thead>
                      <tbody>
                        {appointments.map(a => {
                          const completedLabRequest = labTestRequests.find(
                            (l) => l.prescription?.appointmentId === a.id && l.status === 'COMPLETED'
                          );

                          return (
                          <tr key={a.id} className="border-b border-gray-100 dark:border-gray-700">
                            <td className="px-4 py-3 whitespace-nowrap">
                              {a.appointmentDate ? new Date(a.appointmentDate).toLocaleDateString() : new Date(a.createdAt).toLocaleDateString()}
                            </td>
                            <td className="px-4 py-3 font-medium text-gray-900 dark:text-white">
                              {a.doctor ? a.doctor.name : 'Unknown'}
                            </td>
                            <td className="px-4 py-3">{a.appointmentType}</td>
                            <td className="px-4 py-3">
                               <span className="inline-flex px-2 py-0.5 rounded-full text-xs bg-gray-100 dark:bg-gray-700">{a.status}</span>
                            </td>
                            <td className="px-4 py-3 text-gray-600 dark:text-gray-300 max-w-[200px] truncate">{a.reason || '-'}</td>
                            <td className="px-4 py-3">
                              {completedLabRequest ? (
                                <Link
                                  href={`/doctor/lab-results/${completedLabRequest.id}`}
                                  className="font-medium text-blue-700 hover:text-blue-800 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
                                >
                                  View report
                                </Link>
                              ) : '-'}
                            </td>
                            <td className="px-4 py-3">{a.doctor?.userId === user.id && <Link className="text-blue-700 underline dark:text-blue-400" href={`/outpatient/encounters/${a.id}`}>Open clinical record</Link>}</td>
                          </tr>
                          );
                        })}
                      </tbody>
                   </table>
                 </div>
               )}
            </div>
          )}

          {/* Prescriptions Tab */}
          {currentTab === "prescriptions" && (
            <div>
               <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-6">Prescriptions History</h2>
               {prescriptions.length === 0 ? (
                 <p className="text-gray-500 dark:text-gray-400">No prescriptions found.</p>
               ) : (
                 <div className="space-y-6">
                   <section className="overflow-hidden rounded-xl border border-blue-200 bg-blue-50/50 dark:border-blue-900/50 dark:bg-blue-950/20">
                     <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-200 px-4 py-3 dark:border-blue-900/50">
                       <div>
                         <h3 className="font-semibold text-gray-900 dark:text-white">Medication History</h3>
                         <p className="text-xs text-gray-600 dark:text-gray-400">All medicines prescribed for this patient, newest first.</p>
                       </div>
                       <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800 dark:bg-blue-900/40 dark:text-blue-300">
                         {medicationHistory.length} medicine{medicationHistory.length !== 1 ? 's' : ''}
                       </span>
                     </div>
                     {medicationHistory.length === 0 ? (
                       <p className="p-4 text-sm text-gray-500 dark:text-gray-400">No medicines have been prescribed yet.</p>
                     ) : (
                       <div className="divide-y divide-blue-100 dark:divide-blue-900/40">
                         {medicationHistory.map((medicine) => (
                           <div key={medicine.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                             <div>
                               <p className="font-medium text-gray-900 dark:text-white">
                                 {medicine.medicine?.medicineName || 'Unknown medicine'}
                                 {medicine.isLatestPrescription && (
                                   <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300">Latest</span>
                                 )}
                               </p>
                               <p className="mt-0.5 text-sm text-gray-600 dark:text-gray-400">
                                 {medicine.dosage} · {medicine.frequency} · {medicine.duration}
                                 {medicine.route ? ` · ${medicine.route}` : ''}
                                 {medicine.mealTiming ? ` · ${medicine.mealTiming}` : ''}
                               </p>
                               {medicine.instructions && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{medicine.instructions}</p>}
                             </div>
                             <Link
                               href={`/prescriptions/${medicine.prescriptionId}`}
                               className="shrink-0 text-sm font-medium text-blue-700 hover:text-blue-800 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
                             >
                               {new Date(medicine.prescribedAt).toLocaleDateString()} · Rx #{medicine.prescriptionId}
                             </Link>
                           </div>
                         ))}
                       </div>
                     )}
                   </section>

                   {prescriptions.map(p => (
                     <div key={p.id} className="border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden">
                       <div className="bg-gray-50 dark:bg-gray-800/50 px-4 py-3 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
                         <div>
                           <Link
                             href={`/prescriptions/${p.id}`}
                             className="font-semibold text-blue-700 hover:text-blue-800 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
                           >
                             Prescription #{p.id}
                           </Link>
                           <p className="text-xs text-gray-500 dark:text-gray-400">{new Date(p.createdAt).toLocaleDateString()} by {p.doctor?.name}</p>
                         </div>
                         <div className="flex items-center gap-3">
                           <span className="inline-flex px-2 py-0.5 rounded-full text-xs bg-gray-100 dark:bg-gray-700">{p.status}</span>
                           <Link
                             href={`/prescriptions/${p.id}`}
                             className="text-sm font-medium text-blue-700 hover:text-blue-800 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
                           >
                             View original
                           </Link>
                         </div>
                       </div>
                       <div className="p-4">
                         {p.diagnosis && <div className="mb-4"><h4 className="text-xs font-semibold text-gray-500 uppercase">Diagnosis</h4><p className="text-sm text-gray-800 dark:text-gray-200">{p.diagnosis}</p></div>}
                         
                         {p.medicines.length > 0 && (
                           <div className="mb-4">
                             <h4 className="text-xs font-semibold text-gray-500 uppercase mb-2">Medicines</h4>
                             <ul className="space-y-2">
                               {p.medicines.map(m => (
                                 <li key={m.id} className="text-sm flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 p-2 bg-gray-50 dark:bg-gray-900 rounded-md">
                                   <span className="font-medium text-gray-900 dark:text-white">{m.medicine?.medicineName || 'Unknown'}</span>
                                   <span className="text-gray-600 dark:text-gray-400">{m.dosage} • {m.frequency} • {m.duration}</span>
                                 </li>
                               ))}
                             </ul>
                           </div>
                         )}

                         {p.tests.length > 0 && (
                           <div>
                             <h4 className="text-xs font-semibold text-gray-500 uppercase mb-2">Tests Recommended</h4>
                             <ul className="list-disc pl-5 text-sm text-gray-700 dark:text-gray-300">
                               {p.tests.map(t => (
                                 <li key={t.id}>{t.test?.testName || 'Unknown'} {t.instructions && <span className="text-gray-500">({t.instructions})</span>}</li>
                               ))}
                             </ul>
                           </div>
                         )}
                       </div>
                     </div>
                   ))}
                 </div>
               )}
            </div>
          )}

          {/* Laboratory Tab */}
          {currentTab === "laboratory" && (
            <div>
               <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-6">Laboratory Results</h2>
               {labTestRequests.length === 0 ? (
                 <p className="text-gray-500 dark:text-gray-400">No laboratory records found.</p>
               ) : (
                 <div className="space-y-6">
                   {labTestRequests.map(l => (
                     <div key={l.id} className="border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden">
                       <div className="bg-gray-50 dark:bg-gray-800/50 px-4 py-3 border-b border-gray-200 dark:border-gray-700 flex flex-wrap justify-between items-center gap-2">
                         <div>
                           <p className="font-semibold text-gray-900 dark:text-white">{l.testName}</p>
                           <p className="text-xs text-gray-500 dark:text-gray-400">Requested: {new Date(l.requestedAt).toLocaleDateString()} by {l.doctor?.name}</p>
                         </div>
                         <div className="flex items-center gap-3">
                           <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${
                              l.status === 'COMPLETED' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400' : 
                              'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400'
                           }`}>
                             {l.status}
                           </span>
                           {l.status === 'COMPLETED' && (
                             <Link
                               href={`/doctor/lab-results/${l.id}`}
                               className="text-sm font-medium text-blue-700 hover:text-blue-800 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
                             >
                               {l.reportRevisions[0] ? `View corrected report v${l.reportRevisions[0].version}` : 'View report'}
                             </Link>
                           )}
                         </div>
                       </div>
                       
                       {/* Result Parameters */}
                       <div className="p-0">
                         {l.status !== 'COMPLETED' ? <p className="p-4 text-sm text-gray-500">Results await release.</p> : l.releasedReport || l.reportRevisions.length ? null : l.results && l.results.length > 0 ? (
                           <table className="w-full text-left text-sm text-gray-500 dark:text-gray-400">
                              <thead className="bg-gray-50 dark:bg-gray-800/30 text-xs uppercase border-b border-gray-200 dark:border-gray-700">
                                <tr>
                                  <th className="px-4 py-2">Parameter</th>
                                  <th className="px-4 py-2">Result</th>
                                  <th className="px-4 py-2">Unit</th>
                                  <th className="px-4 py-2">Reference</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                                {l.results.map(r => {
                                  const isHigh = r.flag === "HIGH";
                                  const isLow = r.flag === "LOW";
                                  const isAbnormal = isHigh || isLow || r.flag === "ABNORMAL";
                                  return (
                                    <tr key={r.id} className={isAbnormal ? 'bg-red-50/50 dark:bg-red-900/10' : ''}>
                                      <td className="px-4 py-3 font-medium text-gray-900 dark:text-gray-200">{r.parameter?.name || '-'}</td>
                                      <td className="px-4 py-3">
                                        <span className={`font-semibold ${isHigh ? 'text-red-600 dark:text-red-400' : isLow ? 'text-blue-600 dark:text-blue-400' : isAbnormal ? 'text-amber-600' : 'text-gray-900 dark:text-white'}`}>
                                          {r.value || '-'} {isHigh && '↑'} {isLow && '↓'}
                                        </span>
                                      </td>
                                      <td className="px-4 py-3">{r.parameter?.unit || '-'}</td>
                                      <td className="px-4 py-3 text-xs">{r.parameter?.referenceRange || '-'}</td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                           </table>
                         ) : l.result?.parameters && l.result.parameters.length > 0 ? (
                           <table className="w-full text-left text-sm text-gray-500 dark:text-gray-400">
                             <thead className="bg-gray-50 dark:bg-gray-800/30 text-xs uppercase border-b border-gray-200 dark:border-gray-700">
                               <tr>
                                 <th className="px-4 py-2">Parameter</th>
                                 <th className="px-4 py-2">Result</th>
                                 <th className="px-4 py-2">Unit</th>
                                 <th className="px-4 py-2">Reference</th>
                               </tr>
                             </thead>
                             <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                               {l.result.parameters.map((r) => (
                                 <tr key={r.id}>
                                   <td className="px-4 py-3 font-medium text-gray-900 dark:text-gray-200">{r.parameterName}</td>
                                   <td className="px-4 py-3 font-semibold text-gray-900 dark:text-white">{r.resultValue}</td>
                                   <td className="px-4 py-3">{r.unit || '-'}</td>
                                   <td className="px-4 py-3 text-xs">{r.referenceRange || '-'}</td>
                                 </tr>
                               ))}
                             </tbody>
                           </table>
                         ) : l.textResult ? (
                           <div className="p-4 text-sm text-gray-700 dark:text-gray-300">
                             <div className="whitespace-pre-wrap font-mono bg-gray-50 dark:bg-gray-900 p-3 rounded">{l.textResult}</div>
                           </div>
                         ) : (
                           <div className="p-4 text-sm text-gray-500 dark:text-gray-400 italic">No results recorded yet.</div>
                         )}
                       </div>
                     </div>
                   ))}
                 </div>
               )}
            </div>
          )}

          {/* Billing Tab */}
          {currentTab === "billing" && (
            <div className="flex flex-col items-center justify-center py-16 text-center">
               <div className="w-16 h-16 bg-gray-100 dark:bg-gray-800 rounded-full flex items-center justify-center text-gray-400 mb-4">
                 <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2zM10 8.5a.5.5 0 11-1 0 .5.5 0 011 0zm5 5a.5.5 0 11-1 0 .5.5 0 011 0z" /></svg>
               </div>
               <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-1">No billing records found</h3>
               <p className="text-gray-500 dark:text-gray-400 max-w-sm">
                 There are no invoices or billing records associated with this patient in the current system.
               </p>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}

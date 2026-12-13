"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useSession } from '@/lib/auth-client';
import { bookingRoles } from '@/lib/record-access';
import SlotPicker from '@/components/appointment/SlotPicker';
import AppointmentActions from '@/components/appointment/AppointmentActions';
import { hospitalDate } from '@/modules/appointment/calendar';

const ROLE_LABELS = {
  RECEPTIONIST: "Receptionist",
  ADMIN: "Admin",
  SUPER_ADMIN: "Super Admin",
  DOCTOR: "Doctor",
};

const ROLE_COLORS = {
  RECEPTIONIST: "bg-emerald-100 text-emerald-800",
  ADMIN: "bg-blue-100 text-blue-800",
  SUPER_ADMIN: "bg-purple-100 text-purple-800",
  DOCTOR: "bg-orange-100 text-orange-800",
};

const STATUS_COLORS = {
  SCHEDULED: "bg-blue-100 text-blue-800",
  COMPLETED: "bg-emerald-100 text-emerald-800",
  CANCELLED: "bg-red-100 text-red-800",
};

export default function AppointmentsPage() {
  const { data: session } = useSession();
  const canBook = bookingRoles.some(role => role === session?.user.role);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [doctors, setDoctors] = useState([]);
  const [fees, setFees] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const [searchPhone, setSearchPhone] = useState("");
  const [searchResults, setSearchResults] = useState(null);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState("");

  const [filterCreatedBy, setFilterCreatedBy] = useState("");

  const initialFormState = {
    firstName: "",
    lastName: "",
    phone: "",
    age: "",
    gender: "",
    appointmentType: "",
    doctorId: "",
    appointmentDate: hospitalDate(),
    cnic: "",
    location: "",
    paymentMethod: "",
  };

  const [formData, setFormData] = useState(initialFormState);

  const fetchAppointments = useCallback(async () => {
    setIsLoadingList(true);
    try {
      const res = await fetch("/api/appointments");
      if (res.ok) setAppointments(await res.json());
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoadingList(false);
    }
  }, []);

  useEffect(() => {
    fetch("/api/doctor").then(r => r.ok && r.json()).then(d => d && setDoctors(d)).catch(console.error);
    fetch("/api/appointments/fees").then(r => r.ok && r.json()).then(f => f && setFees(f)).catch(console.error);
    const pending = setTimeout(fetchAppointments, 0);
    return () => clearTimeout(pending);
  }, [fetchAppointments]);

  const handleChange = (e) => setFormData(p => ({ ...p, [e.target.name]: e.target.value }));

  const openBooking = (appointment = null) => {
    setSelectedPatient(appointment);
    setFormData(appointment ? {
      ...initialFormState,
      firstName: appointment.firstName,
      lastName: appointment.lastName,
      phone: appointment.phone,
      age: appointment.age,
      gender: appointment.gender.toUpperCase(),
      location: appointment.location ?? '',
    } : initialFormState);
    setErrorMsg('');
    setSuccessMsg('');
    setIsFormOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMsg(""); setSuccessMsg("");
    try {
      const submission = new FormData(e.currentTarget);
      const res = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...formData, appointmentTime: submission.get('appointmentTime'), smsReminders: submission.has('smsReminders'), patientId: selectedPatient?.patientId, age: parseInt(formData.age, 10), doctorId: formData.doctorId ? parseInt(formData.doctorId, 10) : undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Something went wrong");
      setSuccessMsg("Appointment booked successfully!");
      setFormData(initialFormState);
      setSelectedPatient(null);
      await fetchAppointments();
      setTimeout(() => { setIsFormOpen(false); setSuccessMsg(""); }, 2000);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!searchPhone.trim()) return;
    setIsSearching(true); setSearchError(""); setSearchResults(null);
    try {
      const res = await fetch(`/api/appointments/search?phone=${encodeURIComponent(searchPhone)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Search failed");
      setSearchResults(data);
    } catch (err) { setSearchError(err.message); }
    finally { setIsSearching(false); }
  };

  const creators = Array.from(
    new Map(appointments.filter(a => a.createdBy).map(a => [a.createdBy.id, a.createdBy])).values()
  );

  const displayedAppointments = searchResults !== null
    ? searchResults
    : filterCreatedBy
      ? appointments.filter(a => a.createdBy?.id === filterCreatedBy)
      : appointments;

  const selectedFee = fees.find((f) => f.appointmentType === formData.appointmentType?.toUpperCase().replace(" ", "_"))?.fee;

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">All Appointments</h1>
          <p className="text-sm text-gray-500 mt-1">See which receptionist created each appointment.</p>
        </div>
        {canBook && <button onClick={() => openBooking()}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg shadow hover:bg-blue-700 transition flex items-center gap-2">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          New Appointment
        </button>}
      </div>

      <div className="flex flex-wrap items-center gap-4 mb-4">
        <div className="flex items-center gap-2">
          <label className="text-sm font-medium text-gray-700 whitespace-nowrap">Filter by:</label>
          <select value={filterCreatedBy}
            onChange={(e) => { setFilterCreatedBy(e.target.value); setSearchResults(null); setSearchPhone(""); }}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-blue-500 focus:border-blue-500">
            <option value="">All receptionists</option>
            {creators.map(c => (
              <option key={c.id} value={c.id}>{c.name} — {ROLE_LABELS[c.role] ?? c.role}</option>
            ))}
          </select>
        </div>
        <form onSubmit={handleSearch} className="flex gap-2 ml-auto">
          <input type="text" placeholder="Search by phone..." value={searchPhone}
            onChange={(e) => setSearchPhone(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-blue-500 focus:border-blue-500 w-52" />
          <button type="submit" disabled={isSearching}
            className="bg-gray-800 text-white px-4 py-2 rounded-lg hover:bg-gray-900 transition disabled:opacity-50 text-sm">
            {isSearching ? "..." : "Search"}
          </button>
          {searchResults !== null && (
            <button type="button" onClick={() => { setSearchResults(null); setSearchPhone(""); }}
              className="text-sm text-gray-500 hover:text-gray-800 underline">Clear</button>
          )}
        </form>
      </div>

      {searchError && <div className="mb-4 p-3 bg-red-50 text-red-700 text-sm rounded border border-red-100">{searchError}</div>}

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100">
          <h2 className="text-sm font-semibold text-gray-700">
            {displayedAppointments.length} appointment{displayedAppointments.length !== 1 ? "s" : ""}
            {filterCreatedBy && ` — ${creators.find(c => c.id === filterCreatedBy)?.name}`}
            {searchResults !== null && " — search results"}
          </h2>
        </div>
        {isLoadingList ? (
          <div className="flex items-center justify-center py-16 text-gray-400 text-sm">Loading appointments…</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-gray-500 uppercase bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-6 py-3 font-medium">Patient</th>
                  <th className="px-6 py-3 font-medium">Phone</th>
                  <th className="px-6 py-3 font-medium">Doctor</th>
                  <th className="px-6 py-3 font-medium">Type</th>
                  <th className="px-6 py-3 font-medium">Date</th>
                  <th className="px-6 py-3 font-medium">Price</th>
                  <th className="px-6 py-3 font-medium">Status</th>
                  <th className="px-6 py-3 font-medium">Created By</th>
                  {canBook && <th className="px-6 py-3 font-medium">Booking</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {displayedAppointments.length === 0 ? (
                  <tr><td colSpan={canBook ? 9 : 8} className="px-6 py-16 text-center text-gray-400 text-sm">No appointments found.</td></tr>
                ) : displayedAppointments.map(apt => (
                  <tr key={apt.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4 font-medium text-gray-900 whitespace-nowrap">{apt.firstName} {apt.lastName}</td>
                    <td className="px-6 py-4 text-gray-500">{apt.phone}</td>
                    <td className="px-6 py-4 text-gray-700">{apt.doctor?.name ?? "—"}</td>
                    <td className="px-6 py-4 text-gray-700">{apt.appointmentType}</td>
                    <td className="px-6 py-4 text-gray-500 whitespace-nowrap">
                      {apt.appointmentDate ? new Date(apt.appointmentDate).toLocaleDateString() : new Date(apt.createdAt).toLocaleDateString()}
                      {apt.appointmentTime && ` · ${apt.appointmentTime}`}
                    </td>
                    <td className="px-6 py-4 font-bold text-gray-700">Rs {apt.fee ?? 0}</td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_COLORS[apt.status] ?? "bg-gray-100 text-gray-700"}`}>
                        {apt.status}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      {apt.createdBy ? (
                        <div className="flex flex-col gap-0.5">
                          <span className="text-gray-900 font-medium text-xs">{apt.createdBy.name}</span>
                          <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium w-fit ${ROLE_COLORS[apt.createdBy.role] ?? "bg-gray-100 text-gray-700"}`}>
                            {ROLE_LABELS[apt.createdBy.role] ?? apt.createdBy.role}
                          </span>
                        </div>
                      ) : <span className="text-gray-400 text-xs italic">—</span>}
                    </td>
                    {canBook && <td className="px-6 py-4 whitespace-nowrap">
                      {apt.patientId && <button type="button" className="font-medium text-blue-700 hover:underline" onClick={() => openBooking(apt)}>
                        Book again · #{apt.patientId}
                      </button>}
                      <AppointmentActions visit={apt} doctors={doctors} onUpdated={() => { setSearchResults(null); fetchAppointments(); }} />
                    </td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {isFormOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <h2 className="text-xl font-semibold text-gray-900">New Appointment</h2>
              <button onClick={() => setIsFormOpen(false)} className="text-gray-400 hover:text-gray-600">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="p-6">
              {errorMsg && <div className="mb-4 p-3 bg-red-100 text-red-700 rounded border border-red-200">{errorMsg}</div>}
              {successMsg && <div className="mb-4 p-3 bg-green-100 text-green-700 rounded border border-green-200">{successMsg}</div>}
              <form onSubmit={handleSubmit} className="space-y-4">
                {selectedPatient && <div className="rounded-lg bg-blue-50 p-3 text-sm text-blue-900">
                  Returning patient #{selectedPatient.patientId} · {selectedPatient.firstName} {selectedPatient.lastName}
                </div>}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="block text-sm">Appointment date<input className="block w-full rounded border p-2" type="date" min={hospitalDate()} required name="appointmentDate" value={formData.appointmentDate} onChange={handleChange} /></label>
                  <SlotPicker key={`${formData.doctorId}:${formData.appointmentDate}`} doctorId={formData.doctorId} date={formData.appointmentDate} />
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">First Name *</label>
                    <input required type="text" name="firstName" value={formData.firstName} onChange={handleChange} className="w-full border border-gray-300 rounded-lg p-2.5 focus:ring-blue-500 focus:border-blue-500" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Last Name *</label>
                    <input required type="text" name="lastName" value={formData.lastName} onChange={handleChange} className="w-full border border-gray-300 rounded-lg p-2.5 focus:ring-blue-500 focus:border-blue-500" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Phone *</label>
                    <input required type="tel" name="phone" value={formData.phone} onChange={handleChange} className="w-full border border-gray-300 rounded-lg p-2.5 focus:ring-blue-500 focus:border-blue-500" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Age *</label>
                    <input required type="number" name="age" min="0" max="120" value={formData.age} onChange={handleChange} className="w-full border border-gray-300 rounded-lg p-2.5 focus:ring-blue-500 focus:border-blue-500" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Gender *</label>
                    <select required name="gender" value={formData.gender} onChange={handleChange} className="w-full border border-gray-300 rounded-lg p-2.5 focus:ring-blue-500 focus:border-blue-500">
                      <option value="" disabled>Select Gender</option>
                      <option value="MALE">Male</option>
                      <option value="FEMALE">Female</option>
                      <option value="OTHER">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Appointment Type *</label>
                    <select required name="appointmentType" value={formData.appointmentType} onChange={handleChange} className="w-full border border-gray-300 rounded-lg p-2.5 focus:ring-blue-500 focus:border-blue-500">
                      <option value="">Select...</option>
                      <option value="CHECKUP">Checkup</option>
                      <option value="CONSULTATION">Consultation</option>
                      <option value="FOLLOW_UP">Follow Up</option>
                      <option value="SESSION">Session</option>
                      <option value="OPERATION">Operation</option>
                      <option value="EMERGENCY">Emergency</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Doctor *</label>
                    <select required name="doctorId" value={formData.doctorId} onChange={handleChange} className="w-full border border-gray-300 rounded-lg p-2.5 focus:ring-blue-500 focus:border-blue-500">
                      <option value="">Select Doctor...</option>
                      {doctors.map(d => <option key={d.id} value={d.id}>{d.name} {d.specialization ? `(${d.specialization})` : ""}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">CNIC (Optional)</label>
                    <input type="text" name="cnic" value={formData.cnic} onChange={handleChange} className="w-full border border-gray-300 rounded-lg p-2.5 focus:ring-blue-500 focus:border-blue-500" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Location (Optional)</label>
                    <input type="text" name="location" value={formData.location} onChange={handleChange} className="w-full border border-gray-300 rounded-lg p-2.5 focus:ring-blue-500 focus:border-blue-500" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Payment Method *</label>
                    <select required name="paymentMethod" value={formData.paymentMethod} onChange={handleChange} className="w-full border border-gray-300 rounded-lg p-2.5 focus:ring-blue-500 focus:border-blue-500">
                      <option value="">Select...</option>
                      <option value="CASH">Cash</option>
                      <option value="ONLINE">Online</option>
                    </select>
                  </div>

                  {formData.appointmentType && selectedFee !== undefined && (
                    <div className="md:col-span-2 p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg flex items-center justify-between shadow-sm mt-2">
                      <span className="font-semibold text-lg">{formData.appointmentType}</span>
                      <span className="font-bold text-xl">Received Amount: {selectedFee} Rs.</span>
                    </div>
                  )}

                </div>
                <label className="mt-4 flex items-start gap-2 text-sm text-gray-700">
                  <input type="checkbox" name="smsReminders" />
                  The patient agreed to appointment reminders and schedule updates by SMS at this number.
                </label>
                <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-gray-200">
                  <button type="button" onClick={() => setIsFormOpen(false)} disabled={isLoading}
                    className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition disabled:opacity-50">Cancel</button>
                  <button type="submit" disabled={isLoading}
                    className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition flex items-center gap-2 disabled:opacity-50">
                    {isLoading ? (
                      <>
                        <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                        Submitting...
                      </>
                    ) : "Submit"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

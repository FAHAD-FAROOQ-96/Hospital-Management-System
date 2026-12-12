"use client";

import React, { Suspense, useCallback, useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useSearchParams } from 'next/navigation';
import SlotPicker from '@/components/appointment/SlotPicker';
import { hospitalDate } from '@/modules/appointment/calendar';

export default function NewAppointmentPage() {
  return <Suspense fallback={<p className="p-6">Loading booking form…</p>}><BookingForm /></Suspense>;
}

function BookingForm() {
  const [paymentMethod, setPaymentMethod] = useState("");
  const [doctors, setDoctors] = useState([]);
  const [fees, setFees] = useState([]);
  const [selectedAppointmentType, setSelectedAppointmentType] = useState("");
  const today = hospitalDate();
  const [appointmentDate, setAppointmentDate] = useState(today);
  const [doctorId, setDoctorId] = useState('');
  const registryId = useSearchParams().get('patientId');
  const bookingForm = useRef(null);
  const [selectedPatient, setSelectedPatient] = useState(null);

  useEffect(() => {
    const fetchDoctors = async () => {
      try {
        const res = await fetch("/api/doctor");
        if (res.ok) {
          const data = await res.json();
          setDoctors(data);
        }
      } catch (err) {
        console.error(err);
      }
    };
    const fetchFees = async () => {
      try {
        const res = await fetch("/api/appointments/fees");
        if (res.ok) {
          const data = await res.json();
          setFees(data);
        }
      } catch (err) {
        console.error(err);
      }
    };
    fetchDoctors();
    fetchFees();
  }, []);

  const selectedFee = fees.find((f) => f.appointmentType === selectedAppointmentType?.toUpperCase().replace(" ", "_"))?.fee;

  // Search state
  const [searchPhone, setSearchPhone] = useState("");
  const [searchResults, setSearchResults] = useState(null);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState("");

  // Submit state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submitSuccess, setSubmitSuccess] = useState("");

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!searchPhone.trim()) return;

    setIsSearching(true);
    setSearchError("");
    setSearchResults(null);

    try {
      const res = await fetch(`/api/appointments/search?phone=${encodeURIComponent(searchPhone)}`);
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Search failed");
      }

      setSearchResults(data);
    } catch (err) {
      setSearchError(err.message);
    } finally {
      setIsSearching(false);
    }
  };


  const selectPatient = useCallback((appointment) => {
    const form = bookingForm.current;
    for (const name of ['firstName', 'lastName', 'phone', 'age', 'location']) {
      form.elements.namedItem(name).value = appointment[name] ?? '';
    }
    form.elements.namedItem('gender').value =
      ['Male', 'Female', 'Other'].find(gender => gender.toUpperCase() === appointment.gender?.toUpperCase()) ?? '';
    form.elements.namedItem('cnic').value = '';
    setSelectedPatient(appointment);
    form.elements.namedItem('firstName').focus();
  }, []);

  useEffect(() => {
    if (!registryId) return;
    const controller = new AbortController();
    fetch(`/api/patient/registry?id=${encodeURIComponent(registryId)}`, { signal: controller.signal })
      .then(async response => {
        const patient = await response.json();
        if (!response.ok) throw new Error(patient.error);
        const birth = patient.dateOfBirth?.slice(0, 10);
        const age = birth ? Number(today.slice(0, 4)) - Number(birth.slice(0, 4)) - Number(today.slice(5) < birth.slice(5)) : patient.appointments[0]?.age;
        selectPatient({ ...patient, patientId: patient.id, age });
      })
      .catch(error => { if (!controller.signal.aborted) setSubmitError(error.message); });
    return () => controller.abort();
  }, [registryId, selectPatient, today]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmitError("");
    setSubmitSuccess("");

    const form = e.target;
    const formData = new FormData(form);

    const payload = {
      patientId: selectedPatient?.patientId,
      firstName: formData.get("firstName"),
      lastName: formData.get("lastName"),
      phone: formData.get("phone"),
      age: parseInt(formData.get("age"), 10),
      gender: formData.get("gender")?.toUpperCase(),
      appointmentType: formData.get("appointmentType")?.toUpperCase().replace(" ", "_"),
      doctorId: formData.get("doctorId") ? parseInt(formData.get("doctorId"), 10) : undefined,
      appointmentDate: formData.get("appointmentDate"),
      appointmentTime: formData.get("appointmentTime"),
      cnic: formData.get("cnic") || undefined,
      location: formData.get("location") || undefined,
      paymentMethod: formData.get("paymentMethod")?.toUpperCase(),
      smsReminders: formData.has("smsReminders"),
    };

    try {
      const res = await fetch("/api/appointments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to book appointment");
      }

      setSubmitSuccess("Appointment booked successfully!");
      form.reset();
      setSelectedPatient(null);
      setPaymentMethod(""); // Reset controlled select
      setSelectedAppointmentType("");
      setAppointmentDate(today);
      setDoctorId('');
    } catch (err) {
      setSubmitError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-8">

        {/* Left Side: Appointment Form */}
        <div className="lg:col-span-2 bg-white rounded-2xl shadow-xl overflow-hidden border border-gray-100">

          {/* Header */}
          <div className="bg-blue-600 px-6 py-8 md:px-10 text-white">
            <h2 className="text-3xl font-extrabold mb-2">Book an Appointment</h2>
            <p className="text-blue-100 text-lg">
              Please fill out the form below to schedule your visit.
            </p>
          </div>

          {/* Form */}
          <div className="px-6 py-8 md:px-10">
            {submitError && (
              <div className="mb-6 p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg">
                {submitError}
              </div>
            )}
            {submitSuccess && (
              <div className="mb-6 p-4 bg-green-50 border border-green-200 text-green-700 rounded-lg font-medium">
                {submitSuccess}
              </div>
            )}

            <form ref={bookingForm} onSubmit={handleSubmit} className="space-y-6">
              {selectedPatient && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-blue-50 p-3 text-sm text-blue-900">
                  <span>Returning patient #{selectedPatient.patientId} · {selectedPatient.firstName} {selectedPatient.lastName}</span>
                  <button type="button" className="underline" onClick={() => {
                    setSelectedPatient(null);
                    bookingForm.current?.reset();
                  }}>Clear selection</button>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

                {/* Patient First Name */}
                <div>
                  <label htmlFor="firstName" className="block text-sm font-semibold text-gray-700 mb-1">
                    Patient First Name *
                  </label>
                  <input
                    id="firstName"
                    name="firstName"
                    type="text"
                    required
                    placeholder="e.g. John"
                    className="w-full border border-gray-300 rounded-lg p-3 text-gray-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                  />
                </div>

                {/* Patient Last Name */}
                <div>
                  <label htmlFor="lastName" className="block text-sm font-semibold text-gray-700 mb-1">
                    Patient Last Name *
                  </label>
                  <input
                    id="lastName"
                    name="lastName"
                    type="text"
                    required
                    placeholder="e.g. Doe"
                    className="w-full border border-gray-300 rounded-lg p-3 text-gray-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                  />
                </div>

                {/* Phone Number */}
                <div>
                  <label htmlFor="phone" className="block text-sm font-semibold text-gray-700 mb-1">
                    Phone Number *
                  </label>
                  <input
                    id="phone"
                    name="phone"
                    type="tel"
                    required
                    placeholder="+1 (555) 000-0000"
                    className="w-full border border-gray-300 rounded-lg p-3 text-gray-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                  />
                </div>

                {/* Age */}
                <div>
                  <label htmlFor="age" className="block text-sm font-semibold text-gray-700 mb-1">
                    Age *
                  </label>
                  <input
                    id="age"
                    name="age"
                    type="number"
                    min="0"
                    max="120"
                    required
                    placeholder="e.g. 35"
                    className="w-full border border-gray-300 rounded-lg p-3 text-gray-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                  />
                </div>

                {/* Gender */}
                <div>
                  <label htmlFor="gender" className="block text-sm font-semibold text-gray-700 mb-1">
                    Gender *
                  </label>
                  <select
                    id="gender"
                    name="gender"
                    required
                    defaultValue=""
                    className="w-full border border-gray-300 rounded-lg p-3 text-gray-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white transition-colors"
                  >
                    <option value="" disabled>Select Gender...</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                {/* Appointment Type */}
                <div>
                  <label htmlFor="appointmentType" className="block text-sm font-semibold text-gray-700 mb-1">
                    Appointment Type *
                  </label>
                  <select
                    id="appointmentType"
                    name="appointmentType"
                    required
                    value={selectedAppointmentType}
                    onChange={(e) => setSelectedAppointmentType(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg p-3 text-gray-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white transition-colors"
                  >
                    <option value="" disabled>Select Type...</option>
                    <option value="Checkup">Checkup</option>
                    <option value="Consultation">Consultation</option>
                    <option value="Follow Up">Follow Up</option>
                    <option value="Session">Session</option>
                    <option value="Operation">Operation</option>
                    <option value="Emergency">Emergency</option>
                  </select>
                </div>

                {/* Appointment Date */}
                <div>
                  <label htmlFor="appointmentDate" className="block text-sm font-semibold text-gray-700 mb-1">
                    Appointment Date *
                  </label>
                  <input
                    id="appointmentDate"
                    name="appointmentDate"
                    type="date"
                    min={today}
                    required
                    value={appointmentDate}
                    onChange={(e) => setAppointmentDate(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg p-3 text-gray-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                  />
                </div>

                {/* Doctor */}
                <div>
                  <label htmlFor="doctorId" className="block text-sm font-semibold text-gray-700 mb-1">
                    Doctor *
                  </label>
                  <select
                    id="doctorId"
                    name="doctorId"
                    required
                    value={doctorId}
                    onChange={event => setDoctorId(event.target.value)}
                    className="w-full border border-gray-300 rounded-lg p-3 text-gray-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white transition-colors"
                  >
                    <option value="">Select Doctor...</option>
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} {d.specialization ? `(${d.specialization})` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                {/* CNIC (Optional) */}
                <SlotPicker key={`${doctorId}:${appointmentDate}`} doctorId={doctorId} date={appointmentDate} />
                <div>
                  <label htmlFor="cnic" className="block text-sm font-semibold text-gray-700 mb-1">
                    CNIC <span className="text-gray-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    id="cnic"
                    name="cnic"
                    type="text"
                    placeholder="e.g. 12345-6789012-3"
                    className="w-full border border-gray-300 rounded-lg p-3 text-gray-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                  />
                </div>

                {/* Location (Optional) */}
                <div>
                  <label htmlFor="location" className="block text-sm font-semibold text-gray-700 mb-1">
                    Location <span className="text-gray-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    id="location"
                    name="location"
                    type="text"
                    placeholder="e.g. New York, NY"
                    className="w-full border border-gray-300 rounded-lg p-3 text-gray-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                  />
                </div>

                {/* Show Selected Fee */}
                {selectedAppointmentType && selectedFee !== undefined && (
                  <div className="md:col-span-2 p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg flex items-center justify-between shadow-sm">
                    <span className="font-semibold text-lg">{selectedAppointmentType}</span>
                    <span className="font-bold text-xl">Received Amount: {selectedFee} Rs.</span>
                  </div>
                )}

                {/* Payment Method */}
                <div className="md:col-span-2">
                  <label htmlFor="paymentMethod" className="block text-sm font-semibold text-gray-700 mb-1">
                    Payment Method *
                  </label>
                  <select
                    id="paymentMethod"
                    name="paymentMethod"
                    required
                    className="w-full border border-gray-300 rounded-lg p-3 text-gray-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white transition-colors"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                  >
                    <option value="" disabled>Select Method...</option>
                    <option value="Cash">Cash</option>
                    <option value="Online">Online</option>
                  </select>
                </div>

                {/* Conditional Payment Screenshot */}
                {paymentMethod === "Online" && (
                  <div className="md:col-span-2 bg-blue-50 border border-blue-100 rounded-lg p-4 mt-2">
                    <label htmlFor="paymentScreenshot" className="block text-sm font-semibold text-blue-900 mb-2">
                      Payment Screenshot Upload *
                    </label>
                    <input
                      id="paymentScreenshot"
                      name="paymentScreenshot"
                      required
                      type="file"
                      accept="image/*"
                      className="w-full border border-blue-200 bg-white rounded-md p-2 text-sm text-gray-700 file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:font-semibold file:bg-blue-600 file:text-white hover:file:bg-blue-700 focus:outline-none"
                    />
                    <p className="text-xs text-blue-600 mt-2">Please upload a clear image of your payment confirmation.</p>
                  </div>
                )}
              </div>

              {/* Form Actions */}
              <label className="flex items-start gap-2 text-sm text-gray-700">
                <input type="checkbox" name="smsReminders" />
                The patient agreed to appointment reminders and schedule updates by SMS at this number.
              </label>
              <div className="flex justify-end gap-4 mt-8 pt-6 border-t border-gray-100">
                <Link
                  href="/"
                  className="px-6 py-3 border border-gray-300 rounded-lg text-gray-700 font-medium hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-200 transition-colors"
                >
                  Cancel
                </Link>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 shadow-md transition-colors disabled:opacity-50 flex items-center justify-center min-w-[200px]"
                >
                  {isSubmitting ? (
                    <span className="flex items-center">
                      <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      Submitting...
                    </span>
                  ) : (
                    "Submit Appointment"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Right Side: Appointment Search */}
        <div className="lg:col-span-1 space-y-6">
          {/* Search Box */}
          <div className="bg-white rounded-2xl shadow-xl p-6 border border-gray-100">
            <h3 className="text-xl font-bold text-gray-800 mb-4">Search Appointment</h3>
            <form onSubmit={handleSearch} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Phone Number</label>
                <input
                  type="text"
                  required
                  placeholder="Enter phone..."
                  value={searchPhone}
                  onChange={(e) => setSearchPhone(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg p-3 text-gray-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                />
              </div>
              <button
                type="submit"
                disabled={isSearching}
                className="w-full bg-blue-600 text-white px-4 py-3 rounded-lg hover:bg-blue-700 font-medium transition-colors disabled:opacity-50 flex justify-center items-center"
              >
                {isSearching ? "Searching..." : "Search"}
              </button>
            </form>
            {searchError && (
              <div className="mt-4 p-3 bg-red-50 text-red-700 text-sm rounded border border-red-100">
                {searchError}
              </div>
            )}
          </div>

          {/* Search Results */}
          <div className="bg-white rounded-2xl shadow-xl p-6 border border-gray-100 min-h-[300px]">
            <h3 className="text-xl font-bold text-gray-800 mb-4">Results</h3>

            {!searchResults && !isSearching && (
              <div className="flex items-center justify-center h-48 text-gray-500 text-center">
                Enter a phone number above to find existing appointments.
              </div>
            )}

            {isSearching && (
              <div className="flex items-center justify-center h-48 text-blue-600">
                Searching...
              </div>
            )}

            {searchResults && searchResults.length === 0 && (
              <div className="flex items-center justify-center h-48 text-gray-500 bg-gray-50 rounded-lg border border-dashed border-gray-200">
                No appointment found.
              </div>
            )}

            {searchResults && searchResults.length > 0 && (
              <div className="space-y-4 max-h-[500px] overflow-y-auto pr-2">
                {searchResults.map((apt) => (
                  <div key={apt.id} className="p-4 rounded-xl border border-gray-100 bg-gray-50 shadow-sm">
                    <div className="flex justify-between items-start mb-2">
                      <div>
                        <p className="font-bold text-gray-900">{apt.firstName} {apt.lastName}</p>
                        <p className="text-sm text-gray-500">{apt.phone}</p>
                      </div>
                      <span className="inline-block bg-blue-100 text-blue-800 text-xs px-2 py-1 rounded-full font-medium">
                        {apt.appointmentType}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-sm text-gray-600 mt-3">
                      <div>
                        <span className="font-medium">Age:</span> {apt.age}
                      </div>
                      <div>
                        <span className="font-medium">Gender:</span> {apt.gender}
                      </div>
                      <div>
                        <span className="font-medium">Payment:</span> {apt.paymentMethod}
                      </div>
                      <div>
                        <span className="font-medium">Date:</span> {new Date(apt.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                    {apt.patientId && (
                      <button type="button" onClick={() => selectPatient(apt)} className="mt-3 text-sm font-semibold text-blue-700 hover:underline">
                        Book again for patient #{apt.patientId}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}

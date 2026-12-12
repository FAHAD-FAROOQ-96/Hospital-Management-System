'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { HOSPITAL_CONFIG } from '@/lib/hospitalConfig';
import PrescriptionAddenda from '@/components/PrescriptionAddenda';
import type { FullPrescription } from '@/modules/prescription/prescription.types';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatDate(dateStr: string | Date | null | undefined): string {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-PK', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

function formatTime(dateStr: string | Date | null | undefined): string {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleTimeString('en-PK', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function formatGender(g: string): string {
  return g.charAt(0).toUpperCase() + g.slice(1).toLowerCase();
}

/**
 * Format a medicine row exactly like a real prescription:
 * "Tab. Paracetamol 500 mg (Oral) [Total Qty: 15 Tab.]"
 */
function formatMedicineHeader(med: FullPrescription['medicines'][0]): string {
  const { medicine, quantity, route } = med;
  const form = medicine.dosageForm || '';
  const abbr = getDosageAbbr(form);
  const routeLabel = route ? `(${route})` : '';
  const qty = `[Total Qty: ${quantity} ${abbr || form}]`;
  return `${abbr}. ${medicine.medicineName} ${medicine.strength} ${routeLabel} ${qty}`.trim();
}

function getDosageAbbr(form: string): string {
  const map: Record<string, string> = {
    Tablet: 'Tab',
    Tablets: 'Tab',
    Capsule: 'Cap',
    Capsules: 'Cap',
    Syrup: 'Syr',
    Injection: 'Inj',
    Inhaler: 'Inh',
    Drops: 'Drp',
    Cream: 'Crm',
    Ointment: 'Oint',
    Gel: 'Gel',
    Patch: 'Patch',
    Suppository: 'Supp',
    Powder: 'Pwd',
    Solution: 'Sol',
    Suspension: 'Sus',
    Lotion: 'Lot',
  };
  const normalized = form.trim();
  return map[normalized] || normalized;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 mb-4 print-section">
      <h2 className="text-xs font-bold uppercase tracking-widest text-teal-700 whitespace-nowrap">
        {children}
      </h2>
      <div className="flex-1 h-px bg-teal-200" />
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value?: string | number | null }) {
  return (
    <div className="flex gap-1 text-sm">
      <span className="font-semibold text-gray-600 min-w-[130px] shrink-0">{label}:</span>
      <span className="text-black">{value || '—'}</span>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    AVAILABLE: 'bg-emerald-100 text-emerald-800',
    NOT_AVAILABLE: 'bg-red-100 text-red-800',
    LOW_STOCK: 'bg-amber-100 text-amber-800',
    OUT_OF_STOCK: 'bg-red-100 text-red-800',
    DISCONTINUED: 'bg-gray-200 text-gray-600',
  };
  return (
    <span
      className={`px-2 py-0.5 rounded-full text-xs font-semibold ${map[status] ?? 'bg-gray-100 text-gray-600'}`}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
}

// ─── Loading Skeleton ─────────────────────────────────────────────────────────

function LoadingSkeleton() {
  return (
    <div className="min-h-screen bg-gray-100 flex items-center justify-center p-6">
      <div className="bg-white rounded-xl shadow-lg w-full max-w-4xl p-10 space-y-6 animate-pulse">
        <div className="h-16 bg-gray-200 rounded-lg" />
        <div className="grid grid-cols-2 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-5 bg-gray-200 rounded" />
          ))}
        </div>
        <div className="h-32 bg-gray-200 rounded-lg" />
        <div className="h-48 bg-gray-200 rounded-lg" />
      </div>
    </div>
  );
}

// ─── Error State ──────────────────────────────────────────────────────────────

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="min-h-screen bg-gray-100 flex items-center justify-center p-6">
      <div className="bg-white rounded-xl shadow-lg p-10 max-w-md text-center space-y-4">
        <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto">
          <svg className="w-8 h-8 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
            />
          </svg>
        </div>
        <h2 className="text-xl font-bold text-black">Failed to Load Prescription</h2>
        <p className="text-gray-500 text-sm">{message}</p>
        <div className="flex gap-3 justify-center">
          <button
            onClick={onRetry}
            className="px-5 py-2 bg-teal-600 text-white rounded-lg font-medium hover:bg-teal-700 transition-colors"
          >
            Retry
          </button>
          <button
            onClick={() => window.history.back()}
            className="px-5 py-2 border border-gray-300 text-black rounded-lg font-medium hover:bg-gray-50 transition-colors"
          >
            Go Back
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function PrescriptionPreviewPage() {
  const params = useParams();
  const router = useRouter();
  const prescriptionId = params?.prescriptionId as string;

  const [prescription, setPrescription] = useState<FullPrescription | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isPrinting, setIsPrinting] = useState(false);

  const fetchPrescription = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`/api/prescriptions/${prescriptionId}`);
      const json = await res.json();

      if (!res.ok) {
        throw new Error(json.error || 'Failed to load prescription.');
      }
      setPrescription(json.data);
    } catch (err: any) {
      setError(err.message || 'An unexpected error occurred.');
    } finally {
      setLoading(false);
    }
  }, [prescriptionId]);

  useEffect(() => {
    if (prescriptionId) fetchPrescription();
  }, [prescriptionId, fetchPrescription]);

  const handlePrint = () => {
    setIsPrinting(true);
    setTimeout(() => {
      window.print();
      setIsPrinting(false);
    }, 100);
  };

  const handleDownloadPDF = () => {
    handlePrint(); // Browsers prompt Save as PDF from print dialog
  };

  if (loading) return <LoadingSkeleton />;
  if (error) return <ErrorState message={error} onRetry={fetchPrescription} />;
  if (!prescription)
    return <ErrorState message="Prescription data is unavailable." onRetry={fetchPrescription} />;

  const apt = prescription.appointment;
  const doc = prescription.doctor;
  const patientName = `${apt.firstName} ${apt.lastName}`;
  const generatedDate = formatDate(prescription.createdAt);
  const generatedTime = formatTime(prescription.createdAt);

  return (
    <div className="min-h-screen bg-gray-100 py-8 px-4">
      {/* ── Action Buttons (hidden on print) ─────────────────────────────── */}
      <div className="no-print max-w-4xl mx-auto mb-6 flex flex-wrap items-center gap-3">
        <button
          onClick={() => router.back()}
          className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg text-black font-medium bg-white hover:bg-gray-50 transition-colors shadow-sm"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back
        </button>

        <button
          onClick={() => router.push(`/prescriptions/new`)}
          className="flex items-center gap-2 px-4 py-2 border border-teal-300 rounded-lg text-teal-700 font-medium bg-white hover:bg-teal-50 transition-colors shadow-sm"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
            />
          </svg>
          Edit Prescription
        </button>

        <div className="ml-auto flex gap-3">
          <button
            onClick={handleDownloadPDF}
            className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-lg text-black font-medium hover:bg-gray-50 transition-colors shadow-sm"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
              />
            </svg>
            Download PDF
          </button>

          <button
            onClick={handlePrint}
            disabled={isPrinting}
            className="flex items-center gap-2 px-5 py-2 bg-teal-600 text-white rounded-lg font-semibold hover:bg-teal-700 transition-colors shadow-md disabled:opacity-60"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"
              />
            </svg>
            {isPrinting ? 'Preparing…' : 'Print'}
          </button>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* PRESCRIPTION DOCUMENT                                              */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      <div
        id="prescription-document"
        className="bg-white max-w-4xl mx-auto shadow-xl rounded-xl overflow-hidden print:shadow-none print:rounded-none print:max-w-none"
      >
        <PrescriptionAddenda id={prescription.id} />
        {/* ── HOSPITAL HEADER ─────────────────────────────────────────────── */}
        <div className="bg-gradient-to-r from-teal-700 to-teal-600 text-white px-8 py-6 print-section">
          <div className="flex items-center gap-6">
            {/* Logo Placeholder */}
            <div className="w-16 h-16 rounded-full bg-white/20 border-2 border-white/40 flex items-center justify-center shrink-0">
              {HOSPITAL_CONFIG.logoUrl ? (
                <img
                  src={HOSPITAL_CONFIG.logoUrl}
                  alt="Hospital Logo"
                  className="w-14 h-14 object-contain rounded-full"
                />
              ) : (
                <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.5}
                    d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
                  />
                </svg>
              )}
            </div>

            {/* Hospital Info */}
            <div className="flex-1">
              <h1 className="text-2xl font-extrabold tracking-tight">{HOSPITAL_CONFIG.name}</h1>
              <p className="text-teal-100 text-xs mt-0.5 italic">{HOSPITAL_CONFIG.tagline}</p>
              <p className="text-teal-50 text-xs mt-1">{HOSPITAL_CONFIG.address}</p>
            </div>

            {/* Contact */}
            <div className="text-right text-xs text-teal-100 space-y-1 shrink-0">
              <div className="flex items-center justify-end gap-1">
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"
                  />
                </svg>
                <span>{HOSPITAL_CONFIG.phone}</span>
              </div>
              <div className="flex items-center justify-end gap-1">
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                  />
                </svg>
                <span>{HOSPITAL_CONFIG.email}</span>
              </div>
              <div className="text-teal-200 text-[10px] pt-1">
                🌐 {HOSPITAL_CONFIG.website}
              </div>
            </div>
          </div>
        </div>

        {/* Rx Banner */}
        <div className="bg-teal-50 border-b-2 border-teal-200 px-8 py-2 flex items-center justify-between">
          <span className="text-4xl font-black text-teal-700 leading-none" style={{ fontFamily: 'serif' }}>
            ℞
          </span>
          <span className="text-xs font-semibold text-teal-600 uppercase tracking-widest">
            Medical Prescription
          </span>
          <span className="text-xs text-gray-500">
            Rx #{prescription.id.toString().padStart(6, '0')}
          </span>
        </div>

        {/* ── MAIN CONTENT ─────────────────────────────────────────────────── */}
        <div className="px-8 py-6 space-y-7">

          {/* ── Doctor & Patient (two-column) ──────────────────────────────── */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

            {/* Doctor Information */}
            <div className="bg-gray-50 rounded-xl p-5 border border-gray-200 print-section">
              <SectionTitle>Doctor Information</SectionTitle>
              <div className="space-y-2">
                <InfoRow label="Dr. Name" value={doc.name || 'Dr. (Name Not Set)'} />
                <InfoRow label="Qualification" value={doc.qualification} />
                <InfoRow label="Specialization" value={doc.specialization} />
                <InfoRow label="PMC/PMDC No." value={doc.pmcNumber} />
                <InfoRow label="Department" value={doc.department} />
              </div>
              {/* Signature Placeholder */}
              <div className="mt-5 pt-4 border-t border-dashed border-gray-300">
                <div className="h-14 border-b border-gray-400 w-3/4" />
                <p className="text-[10px] text-gray-400 mt-1">Doctor's Signature</p>
              </div>
            </div>

            {/* Patient Information */}
            <div className="bg-gray-50 rounded-xl p-5 border border-gray-200 print-section">
              <SectionTitle>Patient Information</SectionTitle>
              <div className="space-y-2">
                <InfoRow label="Patient Name" value={patientName} />
                <InfoRow label="Age" value={apt.age ? `${apt.age} Years` : undefined} />
                <InfoRow label="Gender" value={formatGender(apt.gender)} />
                <InfoRow label="Phone" value={apt.phone} />
                <InfoRow label="CNIC" value={apt.cnic} />
                <InfoRow label="Appointment No." value={`APT-${apt.id.toString().padStart(5, '0')}`} />
                <InfoRow label="Patient ID" value={`PAT-${prescription.patientId.toString().padStart(5, '0')}`} />
              </div>
              <div className="mt-3 pt-3 border-t border-gray-200 grid grid-cols-2 gap-2">
                <div className="text-sm">
                  <span className="font-semibold text-gray-600">Date: </span>
                  <span className="text-black">{generatedDate}</span>
                </div>
                <div className="text-sm">
                  <span className="font-semibold text-gray-600">Time: </span>
                  <span className="text-black">{generatedTime}</span>
                </div>
              </div>
            </div>
          </div>

          {/* ── Diagnosis ─────────────────────────────────────────────────── */}
          {prescription.diagnosis && (
            <div className="print-section">
              <SectionTitle>Diagnosis</SectionTitle>
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
                <p className="text-black text-sm whitespace-pre-wrap leading-relaxed">
                  {prescription.diagnosis}
                </p>
              </div>
            </div>
          )}

          {/* ── Medicines ─────────────────────────────────────────────────── */}
          {prescription.medicines.length > 0 && (
            <div>
              <SectionTitle>Prescription</SectionTitle>
              <div className="space-y-4">
                {prescription.medicines.map((med, idx) => (
                  <div
                    key={med.id}
                    className="medicine-row border border-gray-200 rounded-xl p-4 bg-white hover:bg-gray-50 transition-colors"
                  >
                    {/* Medicine header line */}
                    <div className="flex items-start gap-3">
                      <span className="flex-shrink-0 w-6 h-6 rounded-full bg-teal-600 text-white text-xs font-bold flex items-center justify-center mt-0.5">
                        {idx + 1}
                      </span>
                      <div className="flex-1">
                        <p className="font-bold text-black text-sm leading-snug">
                          {formatMedicineHeader(med)}
                        </p>
                        <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-1.5 text-xs">
                          <div>
                            <span className="text-gray-400 uppercase tracking-wide text-[10px]">Dosage</span>
                            <p className="font-semibold text-black">{med.dosage || '—'}</p>
                          </div>
                          <div>
                            <span className="text-gray-400 uppercase tracking-wide text-[10px]">Frequency</span>
                            <p className="font-semibold text-black">{med.frequency || '—'}</p>
                          </div>
                          <div>
                            <span className="text-gray-400 uppercase tracking-wide text-[10px]">Duration</span>
                            <p className="font-semibold text-black">{med.duration || '—'}</p>
                          </div>
                          <div>
                            <span className="text-gray-400 uppercase tracking-wide text-[10px]">Meal Timing</span>
                            <p className="font-semibold text-black">{med.mealTiming || '—'}</p>
                          </div>
                        </div>
                        {med.instructions && (
                          <div className="mt-2 bg-blue-50 border border-blue-100 rounded-lg px-3 py-1.5 text-xs text-blue-800">
                            <span className="font-semibold">Special Instructions: </span>
                            {med.instructions}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── Lab Tests ─────────────────────────────────────────────────── */}
          {prescription.tests.length > 0 && (
            <div className="print-section">
              <SectionTitle>Laboratory Tests</SectionTitle>
              <div className="overflow-x-auto rounded-xl border border-gray-200">
                <table className="min-w-full divide-y divide-gray-200 text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      {['#', 'Test', 'Category', 'Status', 'Instructions'].map((h) => (
                        <th
                          key={h}
                          className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-100">
                    {prescription.tests.map((t, idx) => (
                      <tr key={t.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-gray-500 font-medium">{idx + 1}</td>
                        <td className="px-4 py-3 font-semibold text-black">{t.test.testName}</td>
                        <td className="px-4 py-3 text-gray-600">{t.test.category}</td>
                        <td className="px-4 py-3">
                          <StatusBadge status={t.test.status} />
                        </td>
                        <td className="px-4 py-3 text-gray-500">{t.instructions || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── Referral ──────────────────────────────────────────────────── */}
          {prescription.referralTo && (
            <div className="print-section">
              <SectionTitle>Referral</SectionTitle>
              <div className="bg-purple-50 border border-purple-200 rounded-xl p-4 space-y-2">
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-purple-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  <p className="text-sm font-semibold text-purple-800">
                    Referred to: <span className="font-bold">{prescription.referralTo}</span>
                  </p>
                </div>
                {prescription.referralNotes && (
                  <p className="text-sm text-purple-700 whitespace-pre-wrap pl-6">
                    {prescription.referralNotes}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* ── Follow-Up ─────────────────────────────────────────────────── */}
          {prescription.followUp && (
            <div className="print-section">
              <SectionTitle>Follow-Up</SectionTitle>
              <div className="inline-flex items-center gap-2 bg-teal-50 border border-teal-200 rounded-xl px-5 py-3">
                <svg className="w-5 h-5 text-teal-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                <span className="text-teal-800 font-semibold text-sm">
                  Next Visit: <span className="text-black">{prescription.followUp}</span>
                </span>
              </div>
            </div>
          )}

          {/* ── Advice ────────────────────────────────────────────────────── */}
          {prescription.advice && (
            <div className="print-section">
              <SectionTitle>Advice / Recommendations</SectionTitle>
              <div className="bg-green-50 border border-green-200 rounded-xl p-4">
                <p className="text-black text-sm whitespace-pre-wrap leading-relaxed">
                  {prescription.advice}
                </p>
              </div>
            </div>
          )}

          {/* ── Notes (if any) ────────────────────────────────────────────── */}
          {prescription.notes && (
            <div className="print-section">
              <SectionTitle>Additional Notes</SectionTitle>
              <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">
                <p className="text-black text-sm whitespace-pre-wrap">{prescription.notes}</p>
              </div>
            </div>
          )}
        </div>

        {/* ── FOOTER ──────────────────────────────────────────────────────── */}
        <div className="print-footer border-t-2 border-gray-200 px-8 py-5 bg-gray-50">
          <div className="grid grid-cols-3 gap-6 items-start">
            {/* Doctor Signature */}
            <div className="text-center">
              <div className="h-14 border-b border-gray-400 mx-4 mb-1" />
              <p className="text-xs font-semibold text-black">
                {doc.name || 'Doctor Name'}
              </p>
              <p className="text-[10px] text-gray-400">{doc.qualification || ''}</p>
              <p className="text-[10px] text-gray-400 mt-0.5">Digital Signature</p>
            </div>

            {/* Hospital Stamp */}
            <div className="flex flex-col items-center">
              <div className="w-20 h-20 rounded-full border-2 border-dashed border-gray-300 flex items-center justify-center text-gray-300">
                <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
              </div>
              <p className="text-[10px] text-gray-400 mt-1">Hospital Stamp</p>
            </div>

            {/* Generated info */}
            <div className="text-right space-y-1">
              <p className="text-xs text-gray-500">
                <span className="font-semibold">Generated:</span> {generatedDate}
              </p>
              <p className="text-xs text-gray-500">
                <span className="font-semibold">Time:</span> {generatedTime}
              </p>
              <p className="text-[10px] text-gray-400 mt-2 italic">
                This is a computer-generated prescription.
              </p>
              <p className="text-[10px] text-gray-400">
                Valid only with doctor's signature & hospital stamp.
              </p>
            </div>
          </div>

          {/* Bottom disclaimer */}
          <div className="mt-4 pt-3 border-t border-gray-200 text-center">
            <p className="text-[10px] text-gray-400">
              {HOSPITAL_CONFIG.name} · {HOSPITAL_CONFIG.address} · {HOSPITAL_CONFIG.phone} · {HOSPITAL_CONFIG.email}
            </p>
          </div>
        </div>
      </div>

      {/* Bottom spacer for screen view */}
      <div className="no-print h-12" />
    </div>
  );
}

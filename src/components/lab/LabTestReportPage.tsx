'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { LabTestDefinition } from '@/types/labTest.types';
import { useLabReport } from './useLabReport';
import { LabResultTable } from './LabResultTable';
import {
  ErrorState,
  InfoRow,
  LoadingSkeleton,
  SectionTitle,
  StatusPill,
} from './LabReportPrimitives';

function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-PK', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

interface LabTestReportPageProps {
  testDefinition: LabTestDefinition;
  labTestRequestId: string;
}

export function LabTestReportPage({ testDefinition, labTestRequestId }: LabTestReportPageProps) {
  const router = useRouter();
  const {
    report,
    loading,
    error,
    saving,
    saveError,
    invalidKeys,
    showRequiredErrors,
    refetch,
    setResultValue,
    setComment,
    setPerformedBy,
    setSampleType,
    save,
  } = useLabReport({ testDefinition, labTestRequestId });

  const [justSaved, setJustSaved] = useState<'DRAFT' | 'COMPLETED' | null>(null);

  if (loading) return <LoadingSkeleton />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;
  if (!report) return <ErrorState message="This lab test request could not be found." onRetry={refetch} />;

  const isCompleted = report.status === 'COMPLETED';

  const handleSave = async (status: 'DRAFT' | 'COMPLETED') => {
    setJustSaved(null);
    const result = await save(status);
    if (result.ok) setJustSaved(status);
  };

  return (
    <div className="min-h-screen bg-gray-100 py-8 px-4">
      {/* ── Action bar ─────────────────────────────────────────────────── */}
      <div className="max-w-4xl mx-auto mb-6 flex flex-wrap items-center gap-3">
        <button
          onClick={() => router.back()}
          className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg text-black font-medium bg-white hover:bg-gray-50 transition-colors shadow-sm"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back
        </button>
        <div className="ml-auto flex items-center gap-3">
          {justSaved && (
            <span className="text-sm text-teal-700 font-medium">
              {justSaved === 'COMPLETED' ? 'Marked as completed.' : 'Draft saved.'}
            </span>
          )}
          <StatusPill status={report.status} />
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* REPORT DOCUMENT                                                 */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      <div className="bg-white max-w-4xl mx-auto shadow-xl rounded-xl overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-teal-700 to-teal-600 text-white px-8 py-6">
          <h1 className="text-2xl font-extrabold tracking-tight">{testDefinition.title}</h1>
          <p className="text-teal-100 text-xs mt-1">Laboratory Result Entry</p>
        </div>

        <div className="px-8 py-6 space-y-7">
          {/* ── Patient Information — read only, from the Lab Test Request ── */}
          <div className="bg-gray-50 rounded-xl p-5 border border-gray-200">
            <SectionTitle>Patient Information</SectionTitle>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
              <InfoRow label="Patient Name" value={report.patient.patientName} />
              <InfoRow label="Patient ID" value={report.patient.patientId} />
              <InfoRow label="Age" value={report.patient.age ? `${report.patient.age} Years` : undefined} />
              <InfoRow label="Gender" value={report.patient.gender} />
              <InfoRow label="Doctor" value={report.patient.doctor} />
              <InfoRow label="Test Request ID" value={report.patient.testRequestId} />
              <InfoRow label="Sample Collection Date" value={formatDate(report.patient.sampleCollectionDate)} />
              <InfoRow label="Report Date" value={formatDate(report.patient.reportDate)} />
            </div>
          </div>

          {/* ── Sample Type / Test Type (Glucose only) ─────────────────── */}
          {testDefinition.sampleTypeOptions && (
            <div>
              <SectionTitle>Sample Type / Test Type</SectionTitle>
              <div className="flex gap-3">
                {testDefinition.sampleTypeOptions.map((option) => (
                  <button
                    key={option}
                    type="button"
                    disabled={isCompleted}
                    onClick={() => setSampleType(option)}
                    className={`px-4 py-2 rounded-lg text-sm font-semibold border transition-colors disabled:opacity-60 ${
                      report.sampleType === option
                        ? 'bg-teal-600 border-teal-600 text-white'
                        : 'bg-white border-gray-300 text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* ── Result entry table ─────────────────────────────────────── */}
          <div>
            <SectionTitle>Test Results</SectionTitle>
            <LabResultTable
              parameters={testDefinition.parameters}
              values={report.results}
              onChange={setResultValue}
              context={{ sampleType: report.sampleType }}
              invalidKeys={invalidKeys}
              showRequiredErrors={showRequiredErrors}
              disabled={isCompleted}
            />
          </div>

          {/* ── Technician & comment ───────────────────────────────────── */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <label className="block text-xs font-bold uppercase tracking-widest text-teal-700 mb-2">
                Lab Technician
              </label>
              <input
                type="text"
                value={report.performedBy}
                disabled={isCompleted}
                onChange={(e) => setPerformedBy(e.target.value)}
                placeholder="Technician name"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-black focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-gray-50 disabled:text-gray-400"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-widest text-teal-700 mb-2">
                Technician Notes / Lab Comment
              </label>
              <textarea
                value={report.comment}
                disabled={isCompleted}
                onChange={(e) => setComment(e.target.value)}
                rows={2}
                placeholder="Optional comment"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-black focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-gray-50 disabled:text-gray-400 resize-none"
              />
            </div>
          </div>

          {saveError && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3">
              {saveError}
            </div>
          )}

          {isCompleted && (
            <div className="bg-teal-50 border border-teal-200 text-teal-700 text-sm rounded-lg px-4 py-3">
              This report is completed and locked. Contact an administrator to make corrections.
            </div>
          )}
        </div>

        {/* ── Footer actions ──────────────────────────────────────────── */}
        {!isCompleted && (
          <div className="border-t-2 border-gray-200 px-8 py-5 bg-gray-50 flex flex-wrap justify-end gap-3">
            <button
              onClick={() => handleSave('DRAFT')}
              disabled={saving}
              className="px-5 py-2 border border-gray-300 text-black rounded-lg font-medium bg-white hover:bg-gray-50 transition-colors disabled:opacity-60"
            >
              {saving ? 'Saving…' : 'Save Draft'}
            </button>
            <button
              onClick={() => handleSave('COMPLETED')}
              disabled={saving}
              className="px-5 py-2 bg-teal-600 text-white rounded-lg font-semibold hover:bg-teal-700 transition-colors shadow-md disabled:opacity-60"
            >
              {saving ? 'Saving…' : 'Mark Test as Completed'}
            </button>
          </div>
        )}
      </div>
      <div className="h-12" />
    </div>
  );
}

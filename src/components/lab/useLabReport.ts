'use client';

import { useCallback, useEffect, useState } from 'react';
import type {
  LabReportStatus,
  LabTestDefinition,
  LabTestReportData,
  SaveLabReportPayload,
} from '@/types/labTest.types';
import { isValidNumber } from '@/lib/labTestDefinitions';

interface UseLabReportArgs {
  testDefinition: LabTestDefinition;
  labTestRequestId: string;
}

export function useLabReport({ testDefinition, labTestRequestId }: UseLabReportArgs) {
  const [report, setReport] = useState<LabTestReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [showRequiredErrors, setShowRequiredErrors] = useState(false);

  const fetchReport = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`/api/lab-tests/${labTestRequestId}?test=${testDefinition.key}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load the lab test request.');
      setReport(json.data as LabTestReportData);
    } catch (err: any) {
      setError(err.message || 'An unexpected error occurred.');
    } finally {
      setLoading(false);
    }
  }, [labTestRequestId, testDefinition.key]);

  useEffect(() => {
    if (labTestRequestId) fetchReport();
  }, [labTestRequestId, fetchReport]);

  const setResultValue = useCallback((parameterKey: string, value: string) => {
    setReport((prev) => (prev ? { ...prev, results: { ...prev.results, [parameterKey]: value } } : prev));
  }, []);

  const setComment = useCallback((comment: string) => {
    setReport((prev) => (prev ? { ...prev, comment } : prev));
  }, []);

  const setPerformedBy = useCallback((performedBy: string) => {
    setReport((prev) => (prev ? { ...prev, performedBy } : prev));
  }, []);

  const setSampleType = useCallback((sampleType: string) => {
    setReport((prev) => (prev ? { ...prev, sampleType } : prev));
  }, []);

  const invalidKeys = new Set(
    report
      ? testDefinition.parameters
          .map((p) => p.key)
          .filter((key) => !isValidNumber(report.results[key] ?? ''))
      : [],
  );

  const missingRequiredKeys = report
    ? testDefinition.parameters.map((p) => p.key).filter((key) => (report.results[key] ?? '').trim() === '')
    : [];

  const save = useCallback(
    async (status: LabReportStatus) => {
      if (!report) return { ok: false };

      if (invalidKeys.size > 0) {
        setSaveError('Fix the highlighted result values before saving.');
        return { ok: false };
      }

      if (status === 'COMPLETED' && missingRequiredKeys.length > 0) {
        setShowRequiredErrors(true);
        setSaveError('Enter all required results before marking the test as completed.');
        return { ok: false };
      }

      if (status === 'COMPLETED' && !report.performedBy.trim()) {
        setSaveError('Lab Technician is required to mark the test as completed.');
        return { ok: false };
      }

      setSaving(true);
      setSaveError(null);
      try {
        const payload: SaveLabReportPayload = {
          status,
          sampleType: report.sampleType,
          performedBy: report.performedBy,
          comment: report.comment,
          results: testDefinition.parameters.map((p) => ({
            parameterKey: p.key,
            value: report.results[p.key] ?? '',
          })),
        };
        const res = await fetch(`/api/lab-tests/${labTestRequestId}?test=${testDefinition.key}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Failed to save the report.');
        setReport(json.data as LabTestReportData);
        return { ok: true };
      } catch (err: any) {
        setSaveError(err.message || 'An unexpected error occurred while saving.');
        return { ok: false };
      } finally {
        setSaving(false);
      }
    },
    [report, invalidKeys, missingRequiredKeys, labTestRequestId, testDefinition],
  );

  return {
    report,
    loading,
    error,
    saving,
    saveError,
    invalidKeys,
    missingRequiredKeys,
    showRequiredErrors,
    refetch: fetchReport,
    setResultValue,
    setComment,
    setPerformedBy,
    setSampleType,
    save,
  };
}

'use client';

import { errorMessage } from '@/lib/error-message';
import { useState, useTransition } from 'react';
import { saveTestResults } from '@/lib/actions/lab-result.actions';
import { computeFlag, isValidResultValue } from '@/lib/lab-result-flag';
import type { ResultFormData } from '@/types/lab-template.types';

const FLAG_STYLES: Record<string, string> = {
  NORMAL: 'bg-emerald-100 text-emerald-800',
  LOW: 'bg-amber-100 text-amber-800',
  HIGH: 'bg-red-100 text-red-800',
  ABNORMAL: 'bg-red-100 text-red-800',
  NA: 'bg-gray-100 text-gray-400',
};

export function ResultForm({ initialData }: { initialData: ResultFormData }) {
  const [data, setData] = useState(initialData);
  const [values, setValues] = useState<Record<string, string>>(initialData.results);
  const [notes, setNotes] = useState(initialData.resultNotes ?? '');
  const [followUp, setFollowUp] = useState(initialData.followUpDate ? initialData.followUpDate.slice(0, 10) : '');
  const [discountPercent, setDiscountPercent] = useState<number | null>(initialData.discountPercent);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [showRequired, setShowRequired] = useState(false);
  const [specimen, setSpecimen] = useState('');
  const [isPending, startTransition] = useTransition();

  const isCompleted = data.status === 'COMPLETED';
  const canEdit = data.status === 'IN_PROGRESS';
  const params = data.laboratoryTest?.parameters ?? [];
  const nextAction = data.status === 'PENDING' ? 'collect' : data.status === 'SAMPLE_COLLECTED' ? 'start' : null;

  function advance(action: 'collect' | 'start') {
    setError(null);
    startTransition(async () => {
      try {
        const response = await fetch(`/api/lab/orders/${data.labTestRequestId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, identifier: specimen.trim() || undefined }) });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        setData(previous => ({ ...previous, status: result.status, specimenId: result.specimen?.identifier ?? previous.specimenId }));
      } catch (error) { setError(error instanceof Error ? error.message : 'Could not update the order.'); }
    });
  }

  const invalid = new Set(params.filter((p) => !isValidResultValue(p.resultType, values[p.id] ?? '', p.options)).map((p) => p.id));

  function handleSave(markComplete: boolean) {
    setError(null);
    setMessage(null);

    if (invalid.size > 0) {
      setError('Fix the highlighted result values before saving.');
      return;
    }
    if (markComplete) {
      const missing = params.filter((p) => p.required && (values[p.id] ?? '').trim() === '');
      if (missing.length > 0) {
        setShowRequired(true);
        setError(`Missing required result(s): ${missing.map((p) => p.name).join(', ')}`);
        return;
      }
    }

    startTransition(async () => {
      try {
        const updated = await saveTestResults({
          labTestRequestId: data.labTestRequestId,
          values: params.map((p) => ({ parameterId: p.id, value: values[p.id] ?? '' })),
          resultNotes: notes,
          followUpDate: followUp || null,
          discountPercent: discountPercent,
          markComplete,
        });
        setData(updated);
        setValues(updated.results);
        setMessage(markComplete ? 'Marked as completed.' : 'Draft saved.');
      } catch (e) {
        setError(errorMessage(e, 'Please try again.'));
      }
    });
  }

  return (
    <div className="min-h-screen bg-gray-100 py-8 px-4">
      <div className="max-w-4xl mx-auto mb-6 flex items-center justify-between">
        <span className="text-sm text-gray-500">{message}</span>
        <span className={`px-3 py-1 rounded-full text-xs font-semibold border ${isCompleted ? 'bg-teal-100 text-teal-800 border-teal-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
          {data.status.replaceAll('_', ' ')}
        </span>
      </div>

      <div className="bg-white max-w-4xl mx-auto shadow-xl rounded-xl overflow-hidden">
        <div className="bg-gradient-to-r from-teal-700 to-teal-600 text-white px-8 py-6">
          <h1 className="text-2xl font-extrabold tracking-tight">{data.laboratoryTest?.name ?? data.testName}</h1>
          <p className="text-teal-100 text-xs mt-1">{data.laboratoryTest?.code} · Laboratory Result Entry</p>
        </div>

        <div className="px-8 py-6 space-y-7">
          <div className="bg-gray-50 rounded-xl p-5 border border-gray-200 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
            <InfoRow label="Patient Name" value={data.patient.name} />
            <InfoRow label="Patient ID" value={String(data.patient.patientId)} />
            <InfoRow label="Age" value={data.patient.age ? `${data.patient.age} Years` : undefined} />
            <InfoRow label="Gender" value={data.patient.gender} />
            <InfoRow label="Doctor" value={data.doctor.name} />
            <InfoRow label="Sample Type" value={data.laboratoryTest?.sampleType} />
            <InfoRow label="Specimen ID" value={data.specimenId} />
          </div>

          <div>
            <SectionTitle>Test Results</SectionTitle>
            <div className="overflow-x-auto rounded-xl border border-gray-200">
              <table className="min-w-full divide-y divide-gray-200 text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    {['Parameter', 'Result', 'Unit', 'Reference Range', 'Flag'].map((h) => (
                      <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-100">
                  {params.map((p) => {
                    const raw = values[p.id] ?? '';
                    const flag = computeFlag({ resultType: p.resultType, value: raw, refLow: p.refLow, refHigh: p.refHigh, referenceRange: p.referenceRange });
                    const isInvalid = invalid.has(p.id);
                    const showEmpty = showRequired && p.required && raw.trim() === '';
                    const rangeLabel = p.resultType === 'NUMBER' ? `${p.refLow}–${p.refHigh} ${p.unit ?? ''}` : p.referenceRange || '—';

                    return (
                      <tr key={p.id} className={flag === 'HIGH' || flag === 'LOW' || flag === 'ABNORMAL' ? 'bg-red-50/30' : undefined}>
                        <td className="px-4 py-3 font-semibold text-black">
                          {p.name}
                          {p.required && <span className="text-red-500"> *</span>}
                        </td>
                        <td className="px-4 py-3">
                          {p.resultType === 'NUMBER' || p.resultType === 'TEXT' ? (
                            <input
                              type="text"
                              inputMode={p.resultType === 'NUMBER' ? 'decimal' : 'text'}
                              value={raw}
                              disabled={isCompleted}
                              onChange={(e) => setValues((prev) => ({ ...prev, [p.id]: e.target.value }))}
                              className={`w-32 rounded-lg border px-3 py-1.5 text-sm text-black focus:outline-none focus:ring-2 disabled:bg-gray-50 disabled:text-gray-400 ${isInvalid || showEmpty ? 'border-red-300 focus:ring-red-400' : 'border-gray-300 focus:ring-teal-500'}`}
                            />
                          ) : p.resultType === 'POSITIVE_NEGATIVE' ? (
                            <select
                              value={raw}
                              disabled={isCompleted}
                              onChange={(e) => setValues((prev) => ({ ...prev, [p.id]: e.target.value }))}
                              className={`w-36 rounded-lg border px-3 py-1.5 text-sm text-black focus:outline-none focus:ring-2 disabled:bg-gray-50 disabled:text-gray-400 ${showEmpty ? 'border-red-300' : 'border-gray-300 focus:ring-teal-500'}`}
                            >
                              <option value="">—</option>
                              <option value="Positive">Positive</option>
                              <option value="Negative">Negative</option>
                            </select>
                          ) : (
                            <select
                              value={raw}
                              disabled={isCompleted}
                              onChange={(e) => setValues((prev) => ({ ...prev, [p.id]: e.target.value }))}
                              className={`w-36 rounded-lg border px-3 py-1.5 text-sm text-black focus:outline-none focus:ring-2 disabled:bg-gray-50 disabled:text-gray-400 ${showEmpty ? 'border-red-300' : 'border-gray-300 focus:ring-teal-500'}`}
                            >
                              <option value="">—</option>
                              {(p.options ?? '').split(',').map((o) => o.trim()).filter(Boolean).map((o) => (
                                <option key={o} value={o}>{o}</option>
                              ))}
                            </select>
                          )}
                          {showEmpty && <p className="text-[11px] text-red-500 mt-1">Required</p>}
                        </td>
                        <td className="px-4 py-3 text-gray-600">{p.unit || '—'}</td>
                        <td className="px-4 py-3 text-gray-500 whitespace-nowrap">{rangeLabel}</td>
                        <td className="px-4 py-3">
                          <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${FLAG_STYLES[flag]}`}>{flag === 'NA' ? '—' : flag}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-gray-50 rounded-xl p-5 border border-gray-200">
            <SectionTitle>Pricing & Discount</SectionTitle>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
              <InfoRow label="Base Price" value={data.basePriceAtRequest != null ? `Rs ${data.basePriceAtRequest}` : 'Not Set'} />
              
              <div>
                <label className="block text-xs font-bold uppercase tracking-widest text-teal-700 mb-2">Select Discount</label>
                {data.laboratoryTest?.allowDiscount ? (
                  <div className="space-y-2">
                    <label className="flex items-center gap-2 text-sm text-gray-700">
                      <input type="radio" name="discount" checked={discountPercent === null} disabled={isCompleted} onChange={() => setDiscountPercent(null)} />
                      No Discount
                    </label>
                    {(data.laboratoryTest.discountRules ?? []).map(rule => (
                      <label key={rule.id} className="flex items-center gap-2 text-sm text-gray-700">
                        <input type="radio" name="discount" checked={discountPercent === rule.percent} disabled={isCompleted} onChange={() => setDiscountPercent(rule.percent)} />
                        <span className="font-semibold">{rule.percent}%</span> - <span className="text-gray-500 italic">{rule.instruction}</span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-gray-500 italic">Discounts are not available for this test.</p>
                )}
              </div>
              
              <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 border-t border-gray-200 pt-4 mt-2">
                <InfoRow label="Discount Amount" value={discountPercent !== null && data.basePriceAtRequest != null ? `Rs ${(data.basePriceAtRequest * discountPercent / 100).toFixed(2)}` : 'Rs 0'} />
                <InfoRow label="Final Price" value={data.basePriceAtRequest != null ? `Rs ${(data.basePriceAtRequest - (discountPercent !== null ? data.basePriceAtRequest * discountPercent / 100 : 0)).toFixed(2)}` : 'Not Set'} />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <label className="block text-xs font-bold uppercase tracking-widest text-teal-700 mb-2">Result Notes</label>
              <textarea value={notes} disabled={isCompleted} onChange={(e) => setNotes(e.target.value)} rows={2} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-black focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-gray-50 disabled:text-gray-400 resize-none" />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-widest text-teal-700 mb-2">Follow-Up Date</label>
              <input type="date" value={followUp} disabled={isCompleted} onChange={(e) => setFollowUp(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-black focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-gray-50 disabled:text-gray-400" />
            </div>
          </div>

          {error && <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3">{error}</div>}
          {isCompleted && <div className="bg-teal-50 border border-teal-200 text-teal-700 text-sm rounded-lg px-4 py-3">This report is completed and locked.</div>}
        </div>

        {nextAction && <div className="flex flex-wrap items-end gap-3 p-6">{nextAction === 'collect' && <label>Existing specimen label (optional)
          <input className="block rounded border p-2" maxLength={80} value={specimen} onChange={event => setSpecimen(event.target.value)} /></label>}
          <button disabled={isPending} onClick={() => advance(nextAction)} className="rounded bg-teal-700 px-4 py-2 text-white">{nextAction === 'collect' ? 'Collect sample' : 'Start processing'}</button></div>}
        {data.status === 'COMPLETED' && <a className="block p-6 text-teal-800 underline" href={`/lab/requests/${data.labTestRequestId}/report`}>Open released report</a>}
        {canEdit && (
          <div className="border-t-2 border-gray-200 px-8 py-5 bg-gray-50 flex justify-end gap-3">
            <button onClick={() => handleSave(false)} disabled={isPending} className="px-5 py-2 border border-gray-300 text-black rounded-lg font-medium bg-white hover:bg-gray-50 disabled:opacity-60">
              {isPending ? 'Saving…' : 'Save Result'}
            </button>
            <button onClick={() => handleSave(true)} disabled={isPending} className="px-5 py-2 bg-teal-600 text-white rounded-lg font-semibold hover:bg-teal-700 shadow-md disabled:opacity-60">
              {isPending ? 'Saving…' : 'Complete Test'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 mb-4">
      <h2 className="text-xs font-bold uppercase tracking-widest text-teal-700 whitespace-nowrap">{children}</h2>
      <div className="flex-1 h-px bg-teal-200" />
    </div>
  );
}
function InfoRow({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex gap-1 text-sm">
      <span className="font-semibold text-gray-600 min-w-[130px] shrink-0">{label}:</span>
      <span className="text-black">{value || '—'}</span>
    </div>
  );
}

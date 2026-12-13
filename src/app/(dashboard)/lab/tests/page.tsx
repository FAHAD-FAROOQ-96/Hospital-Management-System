'use client';

import { errorMessage } from '@/lib/error-message';
import { useEffect, useState, useTransition } from 'react';
import {
  addTestParameter,
  createLaboratoryTest,
  deleteTestParameter,
  getLaboratoryTests,
  toggleLaboratoryTestStatus,
  updateLaboratoryTest,
  updateTestParameter,
  setTestDiscountRules,
  deleteLaboratoryTest,
} from '@/lib/actions/lab-test-template.actions';
import type { ResultType } from '@/types/lab-template.types';

type LaboratoryTest = Awaited<ReturnType<typeof getLaboratoryTests>>[number];

interface ParameterDraft {
  id: string; // client id; server id once saved
  savedId?: string;
  name: string;
  unit: string;
  resultType: ResultType;
  referenceRange: string;
  refLow: string;
  refHigh: string;
  options: string;
  required: boolean;
}

interface TestDraft {
  id: string | null;
  name: string;
  code: string;
  category: string;
  sampleType: string;
  description: string;
  basePrice: string;
  allowDiscount: boolean;
  parameters: ParameterDraft[];
  discountRules: { id: string; savedId?: string; percent: string; instruction: string }[];
}

function blankParameter(): ParameterDraft {
  return {
    id: Math.random().toString(36).slice(2),
    name: '',
    unit: '',
    resultType: 'NUMBER',
    referenceRange: '',
    refLow: '',
    refHigh: '',
    options: '',
    required: true,
  };
}

function blankTest(): TestDraft {
  return { id: null, name: '', code: '', category: '', sampleType: '', description: '', basePrice: '', allowDiscount: true, parameters: [blankParameter()], discountRules: [
    { id: Math.random().toString(36).slice(2), percent: '10', instruction: 'Use for eligible returning patients' },
    { id: Math.random().toString(36).slice(2), percent: '20', instruction: 'Use for approved special circumstances' }
  ] };
}

function draftFromTest(test: LaboratoryTest): TestDraft {
  return {
    id: test.id,
    name: test.name,
    code: test.code,
    category: test.category ?? '',
    sampleType: test.sampleType ?? '',
    description: test.description ?? '',
    basePrice: test.basePrice != null ? String(test.basePrice) : '',
    allowDiscount: test.allowDiscount,
    parameters: test.parameters.map((p) => ({
      id: Math.random().toString(36).slice(2),
      savedId: p.id,
      name: p.name,
      unit: p.unit ?? '',
      resultType: p.resultType === 'TEXT' || p.resultType === 'POSITIVE_NEGATIVE' || p.resultType === 'DROPDOWN' ? p.resultType : 'NUMBER',
      referenceRange: p.referenceRange ?? '',
      refLow: p.refLow != null ? String(p.refLow) : '',
      refHigh: p.refHigh != null ? String(p.refHigh) : '',
      options: p.options ?? '',
      required: p.required,
    })),
    discountRules: test.discountRules ? test.discountRules.map(r => ({
      id: Math.random().toString(36).slice(2),
      savedId: r.id,
      percent: String(r.percent),
      instruction: r.instruction
    })) : [],
  };
}

export default function LabTestTemplatesPage() {
  const [tests, setTests] = useState<LaboratoryTest[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [editorOpen, setEditorOpen] = useState(false);
  const [draft, setDraft] = useState<TestDraft>(blankTest);
  const [formError, setFormError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const refresh = () => {
    setLoading(true);
    getLaboratoryTests()
      .then((data) => setTests(data))
      .catch((e) => setLoadError(errorMessage(e, 'Please try again.')))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    const pending = setTimeout(refresh, 0);
    return () => clearTimeout(pending);
  }, []);

  const openCreate = () => {
    setDraft(blankTest());
    setFormError(null);
    setEditorOpen(true);
  };

  const openEdit = (test: LaboratoryTest) => {
    setDraft(draftFromTest(test));
    setFormError(null);
    setEditorOpen(true);
  };

  const addParamRow = () => setDraft((prev) => ({ ...prev, parameters: [...prev.parameters, blankParameter()] }));

  const removeParamRow = (id: string) => {
    const row = draft.parameters.find((p) => p.id === id);
    setDraft((prev) => ({ ...prev, parameters: prev.parameters.filter((p) => p.id !== id) }));
    if (row?.savedId) {
      startTransition(async () => {
        try {
          await deleteTestParameter(row.savedId!);
        } catch (e) {
          setFormError(errorMessage(e, 'Please try again.'));
          refresh();
        }
      });
    }
  };

  const updateParamRow = (id: string, patch: Partial<ParameterDraft>) =>
    setDraft((prev) => ({ ...prev, parameters: prev.parameters.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));

  function validate(): string | null {
    if (!draft.name.trim()) return 'Test name is required.';
    if (!draft.code.trim()) return 'Test code is required.';
    if (draft.parameters.length === 0) return 'Add at least one parameter.';
    for (const p of draft.parameters) {
      if (!p.name.trim()) return 'Every parameter needs a name.';
      if (p.resultType === 'NUMBER' && (p.refLow.trim() === '' || p.refHigh.trim() === '')) {
        return `"${p.name}" needs a numeric reference range (low/high).`;
      }
      if (p.resultType === 'DROPDOWN' && !p.options.trim()) {
        return `"${p.name}" needs dropdown options (comma-separated).`;
      }
    }
    if (draft.allowDiscount) {
      for (const r of draft.discountRules) {
        if (!r.percent.trim() || isNaN(Number(r.percent))) return 'Discount percentage must be a valid number.';
        if (r.instruction.split(/\s+/).filter(Boolean).length !== 5) return 'Every discount rule instruction must be exactly 5 words.';
      }
    }
    return null;
  }

  const handleSave = () => {
    const err = validate();
    if (err) {
      setFormError(err);
      return;
    }
    setFormError(null);

    startTransition(async () => {
      try {
        if (draft.id) {
          await updateLaboratoryTest(draft.id, {
            name: draft.name,
            category: draft.category || undefined,
            sampleType: draft.sampleType || undefined,
            description: draft.description || undefined,
            basePrice: draft.basePrice ? Number(draft.basePrice) : undefined,
            allowDiscount: draft.allowDiscount,
          });
          await setTestDiscountRules(
            draft.id,
            draft.allowDiscount
              ? draft.discountRules.map(r => ({ percent: Number(r.percent), instruction: r.instruction }))
              : []
          );
          for (const p of draft.parameters) {
            const payload = {
              name: p.name,
              unit: p.unit || undefined,
              referenceRange: p.referenceRange || undefined,
              refLow: p.refLow ? Number(p.refLow) : undefined,
              refHigh: p.refHigh ? Number(p.refHigh) : undefined,
              resultType: p.resultType,
              options: p.options || undefined,
              required: p.required,
              displayOrder: draft.parameters.indexOf(p),
            };
            if (p.savedId) await updateTestParameter(p.savedId, payload);
            else await addTestParameter(draft.id, payload);
          }
        } else {
          await createLaboratoryTest({
            name: draft.name,
            code: draft.code,
            category: draft.category || undefined,
            sampleType: draft.sampleType || undefined,
            description: draft.description || undefined,
            basePrice: draft.basePrice ? Number(draft.basePrice) : undefined,
            allowDiscount: draft.allowDiscount,
            parameters: draft.parameters.map((p, i) => ({
              name: p.name,
              unit: p.unit || undefined,
              referenceRange: p.referenceRange || undefined,
              refLow: p.refLow ? Number(p.refLow) : undefined,
              refHigh: p.refHigh ? Number(p.refHigh) : undefined,
              resultType: p.resultType,
              options: p.options || undefined,
              required: p.required,
              displayOrder: i,
            })),
            discountRules: draft.allowDiscount ? draft.discountRules.map(r => ({
               percent: Number(r.percent),
               instruction: r.instruction
            })) : [],
          });
        }
        setEditorOpen(false);
        refresh();
      } catch (e) {
        setFormError(errorMessage(e, 'Please try again.'));
      }
    });
  };

  const handleToggleStatus = (id: string) => {
    startTransition(async () => {
      await toggleLaboratoryTestStatus(id);
      refresh();
    });
  };

  const handleDelete = (id: string, name: string) => {
    if (!window.confirm(`Delete "${name}"? This cannot be undone. Tests with existing patient requests cannot be deleted.`)) return;
    startTransition(async () => {
      try {
        await deleteLaboratoryTest(id);
        refresh();
      } catch (e) {
        alert(errorMessage(e, 'Please try again.'));
      }
    });
  };

  return (
    <div className="min-h-screen bg-gray-100 py-8 px-4">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-black tracking-tight">Laboratory Test Templates</h1>
            <p className="text-sm text-gray-500 mt-1">Defined once here — result forms are generated from these automatically.</p>
          </div>
          <button onClick={openCreate} className="px-5 py-2.5 bg-teal-600 text-white rounded-lg font-semibold hover:bg-teal-700 shadow-md">
            + New Test
          </button>
        </div>

        {loadError && <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3">{loadError}</div>}

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-32 bg-white rounded-xl border animate-pulse" />)}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {tests.map((test) => (
              <div key={test.id} className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-black">{test.name}</h3>
                    <p className="text-xs text-gray-400 mt-0.5">{test.code} · {test.category || 'Uncategorized'}</p>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                      test.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-500'
                    }`}
                  >
                    {test.status}
                  </span>
                </div>
                <p className="text-sm text-gray-600 mt-2 font-medium">Base Price: <span className="text-black">Rs {test.basePrice ?? 'Not Set'}</span> <span className="text-gray-400 ml-2">({test.allowDiscount ? 'Discounts Allowed' : 'No Discounts'})</span></p>
                <p className="text-sm text-gray-600 mt-1">{test.parameters.length} parameter(s): {test.parameters.map((p) => p.name).join(', ')}</p>
                <div className="flex flex-wrap gap-2 mt-4">
                  <button onClick={() => openEdit(test)} className="px-3 py-1.5 text-xs font-semibold border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50">
                    Edit
                  </button>
                  <button onClick={() => handleToggleStatus(test.id)} className="px-3 py-1.5 text-xs font-semibold border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50">
                    {test.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                  </button>
                  <button onClick={() => handleDelete(test.id, test.name)} disabled={isPending} className="px-3 py-1.5 text-xs font-semibold border border-red-200 rounded-lg text-red-600 hover:bg-red-50 disabled:opacity-40">
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {editorOpen && (
        <div className="fixed inset-0 bg-black/40 flex items-start sm:items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl my-8">
            <div className="bg-gradient-to-r from-teal-700 to-teal-600 text-white px-6 py-4 rounded-t-xl flex items-center justify-between">
              <h2 className="font-bold text-lg">{draft.id ? 'Edit Test' : 'New Test'}</h2>
              <button onClick={() => setEditorOpen(false)} className="text-teal-100 hover:text-white">✕</button>
            </div>

            <div className="px-6 py-5 space-y-5 max-h-[70vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="Test Name">
                  <input value={draft.name} onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))} className={inputCls} placeholder="e.g. CBC" />
                </Field>
                <Field label="Test Code">
                  <input value={draft.code} disabled={!!draft.id} onChange={(e) => setDraft((p) => ({ ...p, code: e.target.value.toUpperCase() }))} className={`${inputCls} font-mono disabled:bg-gray-50 disabled:text-gray-400`} placeholder="e.g. CBC" />
                </Field>
                <Field label="Category">
                  <input value={draft.category} onChange={(e) => setDraft((p) => ({ ...p, category: e.target.value }))} className={inputCls} placeholder="e.g. Hematology" />
                </Field>
                <Field label="Sample Type">
                  <input value={draft.sampleType} onChange={(e) => setDraft((p) => ({ ...p, sampleType: e.target.value }))} className={inputCls} placeholder="e.g. Whole Blood" />
                </Field>
                <Field label="Base Price">
                  <input type="number" value={draft.basePrice} onChange={(e) => setDraft((p) => ({ ...p, basePrice: e.target.value }))} className={inputCls} placeholder="e.g. 1500" />
                </Field>
              </div>
              <div className="flex gap-4 items-center px-1">
                <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                  <input type="checkbox" checked={draft.allowDiscount} onChange={(e) => setDraft(p => ({ ...p, allowDiscount: e.target.checked }))} className="w-4 h-4 text-teal-600 rounded border-gray-300 focus:ring-teal-500" />
                  Allow discount on this test
                </label>
              </div>
              <Field label="Description">
                <textarea value={draft.description} onChange={(e) => setDraft((p) => ({ ...p, description: e.target.value }))} rows={2} className={`${inputCls} resize-none`} />
              </Field>
              
              <div className="border border-gray-200 rounded-lg p-4 bg-gray-50 space-y-4">
                <div className="flex gap-4 items-center">
                  <label className="flex items-center gap-2 text-sm font-bold text-gray-700 cursor-pointer">
                    <input type="checkbox" checked={draft.allowDiscount} onChange={(e) => setDraft(p => ({ ...p, allowDiscount: e.target.checked }))} className="w-4 h-4 text-teal-600 rounded border-gray-300 focus:ring-teal-500" />
                    Allow Discretionary Discounts on this Test
                  </label>
                </div>
                
                {draft.allowDiscount && (
                  <div className="space-y-3 pl-6 border-l-2 border-teal-100">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold uppercase tracking-widest text-teal-700">Discount Options</span>
                      <button onClick={() => setDraft(p => ({ ...p, discountRules: [...p.discountRules, { id: Math.random().toString(36).slice(2), percent: '', instruction: '' }] }))} className="text-xs font-semibold text-teal-700 hover:text-teal-900">+ Add Discount Option</button>
                    </div>
                    {draft.discountRules.map(rule => (
                       <div key={rule.id} className="grid grid-cols-1 sm:grid-cols-[100px_1fr_auto] gap-3">
                          <MiniField label="Percent (%)">
                             <input type="number" value={rule.percent} onChange={(e) => setDraft(p => ({ ...p, discountRules: p.discountRules.map(r => r.id === rule.id ? { ...r, percent: e.target.value } : r) }))} className={inputCls} placeholder="e.g. 10" />
                          </MiniField>
                          <MiniField label="Instruction (Exactly 5 words)">
                             <input type="text" value={rule.instruction} onChange={(e) => setDraft(p => ({ ...p, discountRules: p.discountRules.map(r => r.id === rule.id ? { ...r, instruction: e.target.value } : r) }))} className={inputCls} placeholder="e.g. Use for eligible returning patients" />
                          </MiniField>
                          <button onClick={() => setDraft(p => ({ ...p, discountRules: p.discountRules.filter(r => r.id !== rule.id) }))} className="mt-6 p-2 rounded-lg border border-gray-200 text-gray-400 hover:bg-red-50 hover:text-red-600">✕</button>
                       </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase tracking-widest text-teal-700">Parameters</span>
                  <button onClick={addParamRow} className="text-xs font-semibold text-teal-700 hover:text-teal-900">+ Add Parameter</button>
                </div>
                <div className="space-y-3">
                  {draft.parameters.map((p) => (
                    <div key={p.id} className="border border-gray-200 rounded-lg p-4 bg-gray-50 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-[2fr_1fr_1fr_auto] gap-3">
                        <MiniField label="Name">
                          <input value={p.name} onChange={(e) => updateParamRow(p.id, { name: e.target.value })} className={inputCls} />
                        </MiniField>
                        <MiniField label="Unit">
                          <input value={p.unit} onChange={(e) => updateParamRow(p.id, { unit: e.target.value })} className={inputCls} />
                        </MiniField>
                        <MiniField label="Result Type">
                          <select value={p.resultType} onChange={(e) => updateParamRow(p.id, { resultType: e.target.value as ResultType })} className={inputCls}>
                            <option value="NUMBER">Number</option>
                            <option value="TEXT">Text</option>
                            <option value="POSITIVE_NEGATIVE">Positive/Negative</option>
                            <option value="DROPDOWN">Dropdown</option>
                          </select>
                        </MiniField>
                        <button onClick={() => removeParamRow(p.id)} disabled={draft.parameters.length === 1} className="mt-6 p-2 rounded-lg border border-gray-200 text-gray-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30">✕</button>
                      </div>

                      {p.resultType === 'NUMBER' && (
                        <div className="flex items-center gap-2">
                          <input value={p.refLow} onChange={(e) => updateParamRow(p.id, { refLow: e.target.value })} placeholder="Low" className={`${inputCls} w-24`} />
                          <span className="text-gray-400">–</span>
                          <input value={p.refHigh} onChange={(e) => updateParamRow(p.id, { refHigh: e.target.value })} placeholder="High" className={`${inputCls} w-24`} />
                        </div>
                      )}
                      {(p.resultType === 'POSITIVE_NEGATIVE' || p.resultType === 'TEXT') && (
                        <input value={p.referenceRange} onChange={(e) => updateParamRow(p.id, { referenceRange: e.target.value })} placeholder='Expected normal value, e.g. "Negative"' className={inputCls} />
                      )}
                      {p.resultType === 'DROPDOWN' && (
                        <>
                          <input value={p.options} onChange={(e) => updateParamRow(p.id, { options: e.target.value })} placeholder="Comma-separated options" className={inputCls} />
                          <input value={p.referenceRange} onChange={(e) => updateParamRow(p.id, { referenceRange: e.target.value })} placeholder="Expected normal option (optional)" className={inputCls} />
                        </>
                      )}

                      <label className="flex items-center gap-2 text-xs text-gray-600">
                        <input type="checkbox" checked={p.required} onChange={(e) => updateParamRow(p.id, { required: e.target.checked })} />
                        Required to complete the test
                      </label>
                    </div>
                  ))}
                </div>
              </div>

              {formError && <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3">{formError}</div>}
            </div>

            <div className="border-t border-gray-200 px-6 py-4 flex justify-end gap-3 bg-gray-50 rounded-b-xl">
              <button onClick={() => setEditorOpen(false)} className="px-5 py-2 border border-gray-300 text-black rounded-lg font-medium bg-white hover:bg-gray-50">Cancel</button>
              <button onClick={handleSave} disabled={isPending} className="px-5 py-2 bg-teal-600 text-white rounded-lg font-semibold hover:bg-teal-700 disabled:opacity-60">
                {isPending ? 'Saving…' : draft.id ? 'Save Changes' : 'Create Test'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const inputCls = 'w-full rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-black focus:outline-none focus:ring-2 focus:ring-teal-500';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs font-bold uppercase tracking-widest text-teal-700 mb-1.5">{label}</label>
      {children}
    </div>
  );
}
function MiniField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-[11px] font-semibold text-gray-500 mb-1">{label}</label>
      {children}
    </div>
  );
}

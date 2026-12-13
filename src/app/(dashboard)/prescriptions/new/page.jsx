'use client';
import { useState, useCallback, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import MedicalAutocomplete from '@/components/MedicalAutocomplete';

// ─── Constants ────────────────────────────────────────────────────────────────

const DOSAGE_OPTIONS = [
  '1/2 Tablet', '1 Tablet', '2 Tablets',
  '5 ml', '10 ml', '15 ml',
  '1 Capsule', '2 Capsules',
  '1 Injection', '2 Injections',
  'Apply Thin Layer', 'Custom',
];

const FREQUENCY_OPTIONS = [
  'Once Daily', 'Twice Daily', 'Three Times Daily',
  'Every 4 Hours', 'Every 6 Hours', 'Every 8 Hours', 'Every 12 Hours',
  'Morning', 'Morning & Night',
  'Before Breakfast', 'After Breakfast',
  'Before Lunch', 'After Lunch',
  'Before Dinner', 'After Dinner',
  'At Bedtime', 'As Needed', 'Custom',
];

const DURATION_OPTIONS = [
  '1 Day', '3 Days', '5 Days', '7 Days', '10 Days',
  '14 Days', '21 Days', '30 Days',
  'Continue Until Review', 'Custom',
];

const ROUTE_OPTIONS = [
  'Oral', 'IV', 'IM', 'SC', 'Topical',
  'Eye', 'Ear', 'Nasal', 'Nebulizer', 'Other',
];

const MEAL_TIMING_OPTIONS = [
  'Before Meal', 'After Meal', 'With Food',
  'Empty Stomach', 'Bedtime', 'Custom',
];

const REFERRAL_OPTIONS = [
  'Physiotherapy', 'Orthopedic', 'Cardiology', 'Neurology',
  'ENT', 'Eye', 'General Surgery', 'Dermatology',
  'Gynecology', 'Pediatrics', 'Other',
];

const FOLLOW_UP_OPTIONS = [
  '3 Days', '5 Days', '1 Week', '2 Weeks',
  '1 Month', '3 Months', 'Custom',
];

// ─── Sub-components ───────────────────────────────────────────────────────────

function SelectOrCustom({ options, value, onChange, placeholder, id }) {
  const isCustom = value === 'Custom' || (!options.includes(value) && value !== '');
  const displayValue = isCustom && value !== 'Custom' ? value : isCustom ? '' : value;
  const selectValue = options.includes(value) ? value : value === '' ? '' : 'Custom';

  return (
    <div className="space-y-1">
      <select
        id={id}
        value={selectValue}
        onChange={(e) => onChange(e.target.value)}
        className="w-full border border-gray-300 rounded-lg p-2 text-black placeholder-gray-500 text-sm focus:ring-teal-500 focus:border-teal-500 outline-none bg-white"
      >
        <option value="">{placeholder || 'Select…'}</option>
        {options.map((opt) => (
          <option key={opt} value={opt}>{opt}</option>
        ))}
      </select>
      {selectValue === 'Custom' && (
        <input
          type="text"
          value={displayValue}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Enter custom value…"
          className="w-full border border-gray-300 rounded-lg p-2 text-black placeholder-gray-500 text-sm focus:ring-teal-500 focus:border-teal-500 outline-none"
        />
      )}
    </div>
  );
}

function StatusBadge({ status }) {
  const colorMap = {
    AVAILABLE: 'bg-green-100 text-green-800',
    LOW_STOCK: 'bg-yellow-100 text-yellow-800',
    OUT_OF_STOCK: 'bg-red-100 text-red-800',
    DISCONTINUED: 'bg-gray-200 text-gray-600',
    NOT_AVAILABLE: 'bg-red-100 text-red-800',
  };
  return (
    <span className={`px-2.5 py-0.5 inline-flex text-xs leading-5 font-semibold rounded-full ${colorMap[status] || 'bg-gray-100 text-gray-600'}`}>
      {status.replace(/_/g, ' ')}
    </span>
  );
}

function FormLabel({ children, required = false }) {
  return (
    <label className="block text-sm font-semibold text-gray-700 mb-1">
      {children}
      {required && <span className="text-red-500 ml-1">*</span>}
    </label>
  );
}

function SectionCard({ title, children }) {
  return (
    <section className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
      <div className="bg-gray-50 border-b border-gray-200 px-6 py-3">
        <h2 className="text-sm font-bold uppercase tracking-widest text-teal-700">{title}</h2>
      </div>
      <div className="p-6">{children}</div>
    </section>
  );
}

// ─── Default Shapes ───────────────────────────────────────────────────────────

const DEFAULT_MED_DETAILS = {
  dosage: '', frequency: '', duration: '',
  quantity: 1, route: '', mealTiming: '', instructions: '',
};

const DEFAULT_TEST_DETAILS = { instructions: '' };

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function NewPrescriptionPage() {
  const router = useRouter();

  // Appointment lookups
  const [appointments, setAppointments] = useState([]);
  const [takenAppointmentIds, setTakenAppointmentIds] = useState(new Set());
  const [loadingLookups, setLoadingLookups] = useState(true);

  // General info
  const [appointmentId, setAppointmentId] = useState('');
  const [notes, setNotes] = useState('');

  const handleAppointmentChange = (e) => {
    const selectedId = e.target.value;
    setAppointmentId(selectedId);
  };

  // Fetch appointments and existing prescriptions on mount
  useEffect(() => {
    Promise.all([
      fetch('/api/appointments').then((r) => r.json()),
      fetch('/api/prescriptions').then((r) => r.json()),
    ])
      .then(([appts, prescs]) => {
        setAppointments(Array.isArray(appts) ? appts : []);
        // Build a set of appointmentIds that already have a prescription
        const taken = new Set(
          Array.isArray(prescs) ? prescs.map((p) => p.appointmentId) : []
        );
        setTakenAppointmentIds(taken);
      })
      .catch(() => {})
      .finally(() => setLoadingLookups(false));
  }, []);

  // Clinical fields
  const [diagnosis, setDiagnosis] = useState('');
  const [referralTo, setReferralTo] = useState('');
  const [referralNotes, setReferralNotes] = useState('');
  const [followUp, setFollowUp] = useState('');
  const [advice, setAdvice] = useState('');

  // Medicines
  const [medicines, setMedicines] = useState([]);
  const [pendingMed, setPendingMed] = useState(null);
  const [medDetails, setMedDetails] = useState(DEFAULT_MED_DETAILS);

  // Tests
  const [tests, setTests] = useState([]);
  const [pendingTest, setPendingTest] = useState(null);
  const [testDetails, setTestDetails] = useState(DEFAULT_TEST_DETAILS);

  // Submit state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // Medicine handlers
  const handleMedicineSelect = useCallback((item) => {
    setPendingMed(item);
    setMedDetails(DEFAULT_MED_DETAILS);
  }, []);

  const handleAddMedicine = () => {
    if (!pendingMed) return;
    const alreadyAdded = medicines.some((m) => m.id === pendingMed.id);
    if (!alreadyAdded) {
      setMedicines((prev) => [...prev, { ...pendingMed, ...medDetails, _rowId: Date.now() }]);
    }
    setPendingMed(null);
    setMedDetails(DEFAULT_MED_DETAILS);
  };

  const handleRemoveMedicine = (rowId) => {
    setMedicines((prev) => prev.filter((m) => m._rowId !== rowId));
  };

  // Test handlers
  const handleTestSelect = useCallback((item) => {
    setPendingTest(item);
    setTestDetails(DEFAULT_TEST_DETAILS);
  }, []);

  const handleAddTest = () => {
    if (!pendingTest) return;
    const alreadyAdded = tests.some((t) => t.id === pendingTest.id);
    if (!alreadyAdded) {
      setTests((prev) => [...prev, { ...pendingTest, ...testDetails, _rowId: Date.now() }]);
    }
    setPendingTest(null);
    setTestDetails(DEFAULT_TEST_DETAILS);
  };

  const handleRemoveTest = (rowId) => {
    setTests((prev) => prev.filter((t) => t._rowId !== rowId));
  };

  // Submit + redirect
  const handleGeneratePrescription = async () => {
    if (!appointmentId.trim()) {
      setSubmitError('Please enter an Appointment ID.');
      return;
    }

    setIsSubmitting(true);
    setSubmitError('');

    try {
      // Auto-flush any pending (selected but not yet "Add"-clicked) items
      let finalMedicines = medicines;
      if (pendingMed && !medicines.some((m) => m.id === pendingMed.id)) {
        finalMedicines = [...medicines, { ...pendingMed, ...medDetails, _rowId: Date.now() }];
      }

      let finalTests = tests;
      if (pendingTest && !tests.some((t) => t.id === pendingTest.id)) {
        finalTests = [...tests, { ...pendingTest, ...testDetails, _rowId: Date.now() }];
      }

      const payload = {
        appointmentId,
        notes: notes || null,
        diagnosis: diagnosis || null,
        referralTo: referralTo || null,
        referralNotes: referralNotes || null,
        followUp: followUp || null,
        advice: advice || null,
        medicines: finalMedicines.map((m) => ({
          medicineId: m.isCustom ? null : m.id,
          customName: m.isCustom ? m.customName : null,
          dosage: m.dosage,
          frequency: m.frequency,
          duration: m.duration,
          quantity: m.quantity,
          route: m.route || null,
          mealTiming: m.mealTiming || null,
          instructions: m.instructions || null,
        })),
        tests: finalTests.map((t) => ({
          testId: t.isCustom ? null : t.id,
          customName: t.isCustom ? t.customName : null,
          instructions: t.instructions || null,
        })),
      };

      const res = await fetch('/api/prescriptions/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save prescription.');
      }

      // Redirect to the preview page
      router.push(`/prescriptions/${data.data.id}`);
    } catch (err) {
      setSubmitError(err.message || 'An unexpected error occurred.');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4">
      <div className="max-w-5xl mx-auto space-y-6">

        {/* Page header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-extrabold text-gray-900">New Prescription</h1>
            <p className="text-sm text-gray-500 mt-0.5">Fill in all details then click Generate Prescription</p>
          </div>
        </div>

        {submitError && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm font-medium">
            {submitError}
          </div>
        )}

        {/* ── General Info ───────────────────────────────────────────────── */}
        <SectionCard title="General Information">
          <div className="grid grid-cols-1 gap-4">

            {/* Appointment */}
            <div>
              <FormLabel required>Appointment</FormLabel>
              {loadingLookups ? (
                <div className="w-full border border-gray-300 rounded-lg p-2.5 text-gray-400 text-sm bg-gray-50">Loading…</div>
              ) : (
                <select
                  id="appointmentSelect"
                  value={appointmentId}
                  onChange={handleAppointmentChange}
                  className="w-full border border-gray-300 rounded-lg p-2.5 text-black text-sm focus:ring-teal-500 focus:border-teal-500 outline-none bg-white"
                >
                  <option value="">— Select appointment —</option>
                  {appointments.map((a) => {
                    const isTaken = takenAppointmentIds.has(a.id);
                    return (
                      <option key={a.id} value={a.id} disabled={isTaken}>
                        #{a.id} · {a.firstName} {a.lastName}{isTaken ? ' (already prescribed)' : ''}
                      </option>
                    );
                  })}
                </select>
              )}
            </div>
            <div>
              <FormLabel>Notes (Optional)</FormLabel>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Additional notes…"
                className="w-full border border-gray-300 rounded-lg p-2.5 text-black placeholder-gray-500 text-sm focus:ring-teal-500 focus:border-teal-500 outline-none resize-none"
              />
            </div>
          </div>
        </SectionCard>

        {/* ── Diagnosis ─────────────────────────────────────────────────── */}
        <SectionCard title="Diagnosis">
          <div>
            <FormLabel>Diagnosis</FormLabel>
            <textarea
              rows={4}
              value={diagnosis}
              onChange={(e) => setDiagnosis(e.target.value)}
              placeholder="Enter diagnosis (one per line or as paragraph)…"
              className="w-full border border-gray-300 rounded-lg p-2.5 text-black placeholder-gray-500 text-sm focus:ring-teal-500 focus:border-teal-500 outline-none resize-none"
            />
          </div>
        </SectionCard>

        {/* ── Medicines ─────────────────────────────────────────────────── */}
        <SectionCard title="Add Medicine">
          <div className="flex flex-col sm:flex-row gap-3 mb-4">
            <div className="flex-1">
              <FormLabel>Search Medicine</FormLabel>
              <MedicalAutocomplete
                type="medicine"
                placeholder="Type medicine name…"
                onSelect={handleMedicineSelect}
              />
            </div>
          </div>

          {/* Pending medicine detail panel */}
          {pendingMed && (
            <div className="border border-teal-200 bg-teal-50 rounded-xl p-4 mb-4 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-semibold text-gray-900">{pendingMed.medicineName}</p>
                  <p className="text-sm text-gray-500">
                    {pendingMed.strength}&nbsp;·&nbsp;
                    <StatusBadge status={pendingMed.status} />
                  </p>
                </div>
                <button
                  onClick={() => setPendingMed(null)}
                  className="text-gray-400 hover:text-gray-600 text-lg leading-none"
                  aria-label="Clear selection"
                >✕</button>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Dosage</label>
                  <SelectOrCustom
                    id="med-dosage"
                    options={DOSAGE_OPTIONS}
                    value={medDetails.dosage}
                    onChange={(val) => setMedDetails((p) => ({ ...p, dosage: val }))}
                    placeholder="Select dosage…"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Frequency</label>
                  <SelectOrCustom
                    id="med-frequency"
                    options={FREQUENCY_OPTIONS}
                    value={medDetails.frequency}
                    onChange={(val) => setMedDetails((p) => ({ ...p, frequency: val }))}
                    placeholder="Select frequency…"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Duration</label>
                  <SelectOrCustom
                    id="med-duration"
                    options={DURATION_OPTIONS}
                    value={medDetails.duration}
                    onChange={(val) => setMedDetails((p) => ({ ...p, duration: val }))}
                    placeholder="Select duration…"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Route</label>
                  <SelectOrCustom
                    id="med-route"
                    options={ROUTE_OPTIONS}
                    value={medDetails.route}
                    onChange={(val) => setMedDetails((p) => ({ ...p, route: val }))}
                    placeholder="Select route…"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Meal Timing</label>
                  <SelectOrCustom
                    id="med-mealTiming"
                    options={MEAL_TIMING_OPTIONS}
                    value={medDetails.mealTiming}
                    onChange={(val) => setMedDetails((p) => ({ ...p, mealTiming: val }))}
                    placeholder="Select timing…"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Total Quantity</label>
                  <input
                    type="number"
                    min="1"
                    value={medDetails.quantity}
                    onChange={(e) => setMedDetails((p) => ({ ...p, quantity: parseInt(e.target.value) || 1 }))}
                    className="w-full border border-gray-300 rounded-lg p-2 text-black placeholder-gray-500 text-sm focus:ring-teal-500 focus:border-teal-500 outline-none"
                  />
                </div>
                <div className="col-span-2 md:col-span-3">
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Special Instructions</label>
                  <textarea
                    rows={2}
                    value={medDetails.instructions}
                    onChange={(e) => setMedDetails((p) => ({ ...p, instructions: e.target.value }))}
                    placeholder="e.g. Take after meals, avoid grapefruit…"
                    className="w-full border border-gray-300 rounded-lg p-2 text-sm focus:ring-teal-500 focus:border-teal-500 outline-none resize-none"
                  />
                </div>
              </div>

              <button
                onClick={handleAddMedicine}
                className="bg-teal-600 text-white px-5 py-2 rounded-lg font-medium hover:bg-teal-700 transition-colors text-sm"
              >
                + Add to Prescription
              </button>
            </div>
          )}

          {/* Medicine table */}
          <div className="overflow-x-auto rounded-xl border border-gray-200">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  {['Medicine', 'Strength', 'Status', 'Route', 'Dosage', 'Frequency', 'Duration', 'Qty', 'Meal', 'Instructions', ''].map((h) => (
                    <th key={h} className="px-3 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-100">
                {medicines.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-6 py-8 text-center text-gray-400 text-sm">
                      No medicines added yet. Search and select a medicine above.
                    </td>
                  </tr>
                ) : (
                  medicines.map((med) => (
                    <tr key={med._rowId} className="hover:bg-gray-50 transition-colors">
                      <td className="px-3 py-3 text-sm font-semibold text-gray-900 whitespace-nowrap">{med.medicineName}</td>
                      <td className="px-3 py-3 text-sm text-gray-500 whitespace-nowrap">{med.strength || '—'}</td>
                      <td className="px-3 py-3 whitespace-nowrap"><StatusBadge status={med.status} /></td>
                      <td className="px-3 py-3 text-sm text-gray-500 whitespace-nowrap">{med.route || '—'}</td>
                      <td className="px-3 py-3 text-sm text-gray-500 whitespace-nowrap">{med.dosage || '—'}</td>
                      <td className="px-3 py-3 text-sm text-gray-500 whitespace-nowrap">{med.frequency || '—'}</td>
                      <td className="px-3 py-3 text-sm text-gray-500 whitespace-nowrap">{med.duration || '—'}</td>
                      <td className="px-3 py-3 text-sm text-gray-500 whitespace-nowrap">{med.quantity}</td>
                      <td className="px-3 py-3 text-sm text-gray-500 whitespace-nowrap">{med.mealTiming || '—'}</td>
                      <td className="px-3 py-3 text-sm text-gray-500 max-w-[150px]">
                        <span className="block truncate" title={med.instructions || ''}>{med.instructions || '—'}</span>
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <button onClick={() => handleRemoveMedicine(med._rowId)} className="text-red-500 hover:text-red-700 text-sm font-medium">Remove</button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </SectionCard>

        {/* ── Lab Tests ─────────────────────────────────────────────────── */}
        <SectionCard title="Add Lab Test">
          <div className="mb-4">
            <FormLabel>Search Lab Test</FormLabel>
            <MedicalAutocomplete
              type="test"
              placeholder="Type test name… (e.g. CBC, LFT)"
              onSelect={handleTestSelect}
            />
          </div>

          {pendingTest && (
            <div className="border border-teal-200 bg-teal-50 rounded-xl p-4 mb-4 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-semibold text-gray-900">{pendingTest.testName}</p>
                  <p className="text-sm text-gray-500">
                    {pendingTest.category}&nbsp;·&nbsp;
                    <StatusBadge status={pendingTest.status} />
                  </p>
                </div>
                <button onClick={() => setPendingTest(null)} className="text-gray-400 hover:text-gray-600 text-lg leading-none" aria-label="Clear test selection">✕</button>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Instructions (Optional)</label>
                <textarea
                  rows={2}
                  value={testDetails.instructions}
                  onChange={(e) => setTestDetails((p) => ({ ...p, instructions: e.target.value }))}
                  placeholder="e.g. Fasting required…"
                  className="w-full border border-gray-300 rounded-lg p-2 text-black placeholder-gray-500 text-sm focus:ring-teal-500 focus:border-teal-500 outline-none resize-none"
                />
              </div>
              <button onClick={handleAddTest} className="bg-teal-600 text-white px-5 py-2 rounded-lg font-medium hover:bg-teal-700 transition-colors text-sm">
                + Add to Tests
              </button>
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border border-gray-200">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  {['Test Name', 'Category', 'Status', 'Instructions', ''].map((h) => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-100">
                {tests.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-8 text-center text-gray-400 text-sm">
                      No lab tests added yet.
                    </td>
                  </tr>
                ) : (
                  tests.map((test) => (
                    <tr key={test._rowId} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3 text-sm font-semibold text-gray-900 whitespace-nowrap">{test.testName}</td>
                      <td className="px-4 py-3 text-sm text-gray-500 whitespace-nowrap">{test.category}</td>
                      <td className="px-4 py-3 whitespace-nowrap"><StatusBadge status={test.status} /></td>
                      <td className="px-4 py-3 text-sm text-gray-500 max-w-[200px]">
                        <span className="block truncate" title={test.instructions || ''}>{test.instructions || '—'}</span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button onClick={() => handleRemoveTest(test._rowId)} className="text-red-500 hover:text-red-700 text-sm font-medium">Remove</button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </SectionCard>

        {/* ── Referral ──────────────────────────────────────────────────── */}
        <SectionCard title="Referral (Optional)">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <FormLabel>Refer Patient To</FormLabel>
              <SelectOrCustom
                id="referralTo"
                options={REFERRAL_OPTIONS}
                value={referralTo}
                onChange={setReferralTo}
                placeholder="Select department…"
              />
            </div>
            <div>
              <FormLabel>Referral Notes</FormLabel>
              <textarea
                rows={3}
                value={referralNotes}
                onChange={(e) => setReferralNotes(e.target.value)}
                placeholder="Reason for referral, specific instructions…"
                className="w-full border border-gray-300 rounded-lg p-2.5 text-black placeholder-gray-500 text-sm focus:ring-teal-500 focus:border-teal-500 outline-none resize-none"
              />
            </div>
          </div>
        </SectionCard>

        {/* ── Follow-Up ─────────────────────────────────────────────────── */}
        <SectionCard title="Follow-Up">
          <div className="max-w-sm">
            <FormLabel>Next Visit</FormLabel>
            <SelectOrCustom
              id="followUp"
              options={FOLLOW_UP_OPTIONS}
              value={followUp}
              onChange={setFollowUp}
              placeholder="Select follow-up period…"
            />
          </div>
        </SectionCard>

        {/* ── Advice ────────────────────────────────────────────────────── */}
        <SectionCard title="Advice / Recommendations">
          <div>
            <FormLabel>Doctor&apos;s Advice</FormLabel>
            <textarea
              rows={5}
              value={advice}
              onChange={(e) => setAdvice(e.target.value)}
              placeholder="e.g. Drink plenty of water, avoid strenuous activity for 3 days, maintain a balanced diet…"
              className="w-full border border-gray-300 rounded-lg p-2.5 text-black placeholder-gray-500 text-sm focus:ring-teal-500 focus:border-teal-500 outline-none resize-none"
            />
          </div>
        </SectionCard>

        {/* ── Action Buttons ─────────────────────────────────────────────── */}
        <div className="flex justify-end gap-4 pb-10">
          <button
            type="button"
            onClick={() => router.back()}
            className="px-5 py-2.5 border border-gray-300 rounded-lg text-gray-700 font-medium hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleGeneratePrescription}
            disabled={isSubmitting}
            className="flex items-center gap-2 px-7 py-2.5 bg-teal-600 text-white rounded-lg font-semibold hover:bg-teal-700 transition-colors shadow-md disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isSubmitting ? (
              <>
                <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Generating…
              </>
            ) : (
              <>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                Generate Prescription
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

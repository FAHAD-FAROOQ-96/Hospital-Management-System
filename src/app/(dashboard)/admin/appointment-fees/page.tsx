'use client';

import { errorMessage } from '@/lib/error-message';
import React, { useState, useEffect } from 'react';
import Link from 'next/link';

interface FeeSetting {
  appointmentType: string;
  fee: number;
}

export default function AppointmentFeesPage() {
  const [fees, setFees] = useState<FeeSetting[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null); // holds the type currently saving
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // For editing state
  const [editValues, setEditValues] = useState<Record<string, number>>({});

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/admin/appointment-fees', { signal: controller.signal })
      .then(async res => {
        if (!res.ok) throw new Error('Failed to load appointment fees');
        const data: FeeSetting[] = await res.json();
        if (controller.signal.aborted) return;
        setFees(data);
        setEditValues(Object.fromEntries(data.map(item => [item.appointmentType, item.fee])));
      })
      .catch(err => {
        if (!controller.signal.aborted) setError(errorMessage(err, 'An error occurred while fetching fees'));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, []);

  const handleFeeChange = (type: string, value: string) => {
    const numericVal = parseFloat(value);
    setEditValues(prev => ({
      ...prev,
      [type]: isNaN(numericVal) ? 0 : numericVal,
    }));
  };

  const handleSave = async (type: string) => {
    setSaving(type);
    setError(null);
    setSuccess(null);
    const feeToSave = editValues[type] ?? 0;

    try {
      const res = await fetch('/api/admin/appointment-fees', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          appointmentType: type,
          fee: feeToSave,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to update fee');
      }

      setSuccess(`Successfully updated fee for ${formatTypeLabel(type)} to Rs ${feeToSave.toLocaleString()}`);
      
      // Update local state
      setFees(prev => prev.map(item => item.appointmentType === type ? { ...item, fee: feeToSave } : item));
    } catch (err) {
      setError(errorMessage(err, 'An error occurred while saving'));
    } finally {
      setSaving(null);
    }
  };

  const formatTypeLabel = (type: string) => {
    return type
      .replace(/_/g, ' ')
      .toLowerCase()
      .replace(/\b\w/g, c => c.toUpperCase());
  };

  const getTypeDescription = (type: string) => {
    switch (type) {
      case 'CHECKUP': return 'Routine wellness and basic physical checkups.';
      case 'CONSULTATION': return 'In-depth medical advice with specialists.';
      case 'FOLLOW_UP': return 'Post-treatment follow-up and monitoring.';
      case 'SESSION': return 'Therapy, counseling, or rehab sessions.';
      case 'OPERATION': return 'Surgical procedures and operations.';
      case 'EMERGENCY': return 'Urgent or emergency medical attention.';
      default: return 'Standard medical appointments.';
    }
  };

  const getTypeEmoji = (type: string) => {
    switch (type) {
      case 'CHECKUP': return '🩺';
      case 'CONSULTATION': return '👨‍⚕️';
      case 'FOLLOW_UP': return '📅';
      case 'SESSION': return '🧠';
      case 'OPERATION': return '🔪';
      case 'EMERGENCY': return '🚨';
      default: return '📝';
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-6 md:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        
        {/* Navigation & Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400 mb-1">
              <Link href="/admin/dashboard" className="hover:text-blue-600">Admin Dashboard</Link>
              <span>/</span>
              <span className="text-gray-800 dark:text-gray-200 font-medium">Appointment Fees</span>
            </div>
            <h1 className="text-3xl font-extrabold text-gray-900 dark:text-white flex items-center gap-2">
              💰 Appointment Fee Settings
            </h1>
            <p className="text-gray-600 dark:text-gray-400 text-sm mt-1">
              Configure base pricing and consultation fees for each appointment type.
            </p>
          </div>
          <Link
            href="/admin/dashboard"
            className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 bg-white border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700 px-4 py-2 rounded-xl shadow-sm transition"
          >
            ← Back to Dashboard
          </Link>
        </div>

        {/* Notifications */}
        {error && (
          <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm font-medium animate-pulse">
            ⚠️ {error}
          </div>
        )}
        {success && (
          <div className="p-4 bg-green-50 border border-green-200 text-green-700 rounded-xl text-sm font-medium">
            ✅ {success}
          </div>
        )}

        {/* Loading state */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2, 3, 4, 5, 6].map(i => (
              <div key={i} className="bg-white dark:bg-gray-800 p-6 rounded-xl border border-gray-100 dark:border-gray-800 animate-pulse space-y-3">
                <div className="h-6 w-1/3 bg-gray-200 dark:bg-gray-700 rounded"></div>
                <div className="h-4 w-2/3 bg-gray-100 dark:bg-gray-700/50 rounded"></div>
                <div className="h-10 w-full bg-gray-200 dark:bg-gray-700 rounded mt-4"></div>
              </div>
            ))}
          </div>
        ) : (
          /* Fees Form Grid */
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {fees.map(({ appointmentType, fee }) => {
              const currentEditVal = editValues[appointmentType] ?? fee;
              const hasChanged = currentEditVal !== fee;
              const isSavingThis = saving === appointmentType;
              const emoji = getTypeEmoji(appointmentType);
              const label = formatTypeLabel(appointmentType);
              const description = getTypeDescription(appointmentType);

              return (
                <div 
                  key={appointmentType} 
                  className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-700 hover:shadow-md transition flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="text-2xl">{emoji}</span>
                        <h3 className="text-lg font-bold text-gray-900 dark:text-white">{label}</h3>
                      </div>
                      <span className="text-xs font-mono bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-300 px-2.5 py-0.5 rounded-full">
                        {appointmentType}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mb-6">{description}</p>
                  </div>

                  <div className="space-y-3">
                    <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400">
                      Fee Amount (PKR)
                    </label>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-medium text-sm">Rs</span>
                        <input
                          type="number"
                          min="0"
                          step="50"
                          value={currentEditVal === 0 ? '' : currentEditVal}
                          onChange={(e) => handleFeeChange(appointmentType, e.target.value)}
                          placeholder="0"
                          className="w-full bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl py-2.5 pl-9 pr-4 text-sm font-semibold text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition outline-none"
                        />
                      </div>
                      <button
                        onClick={() => handleSave(appointmentType)}
                        disabled={!hasChanged || isSavingThis}
                        className={`px-4 py-2.5 rounded-xl text-sm font-bold shadow-sm transition flex items-center justify-center gap-1.5 min-w-[80px] ${
                          hasChanged 
                            ? 'bg-blue-600 hover:bg-blue-700 text-white cursor-pointer' 
                            : 'bg-gray-100 dark:bg-gray-700 text-gray-400 cursor-not-allowed'
                        }`}
                      >
                        {isSavingThis ? (
                          <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                        ) : 'Save'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

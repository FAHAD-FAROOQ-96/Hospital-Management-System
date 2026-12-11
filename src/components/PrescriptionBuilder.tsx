'use client';

import React, { useState } from 'react';
import MedicalAutocomplete, { MedicineResult, TestResult } from './MedicalAutocomplete';

export default function PrescriptionBuilder() {
  const [medicines, setMedicines] = useState<MedicineResult[]>([]);
  const [tests, setTests] = useState<TestResult[]>([]);

  const handleMedicineSelect = (item: MedicineResult | TestResult) => {
    const medicine = item as MedicineResult;
    if (!medicines.find(m => m.id === medicine.id)) {
      setMedicines([...medicines, medicine]);
    }
  };

  const handleTestSelect = (item: MedicineResult | TestResult) => {
    const test = item as TestResult;
    if (!tests.find(t => t.id === test.id)) {
      setTests([...tests, test]);
    }
  };

  const removeMedicine = (id: number) => {
    setMedicines(medicines.filter(m => m.id !== id));
  };

  const removeTest = (id: number) => {
    setTests(tests.filter(t => t.id !== id));
  };

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-8 bg-white rounded-xl shadow-md border border-gray-100">
      <h2 className="text-2xl font-bold text-gray-800 border-b pb-4">Prescription Builder</h2>
      
      <div className="grid md:grid-cols-2 gap-8">
        {/* Medicine Section */}
        <div className="space-y-4">
          <h3 className="text-lg font-semibold text-gray-700">Add Medicine</h3>
          <MedicalAutocomplete 
            type="medicine" 
            placeholder="Search medicines (e.g., Panadol)..."
            onSelect={handleMedicineSelect} 
          />
          
          {medicines.length > 0 && (
            <div className="mt-4 border rounded-lg overflow-hidden">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Medicine</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Strength</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Action</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {medicines.map(med => (
                    <tr key={med.id}>
                      <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900">{med.medicineName}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">{med.strength}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-right text-sm font-medium">
                        <button onClick={() => removeMedicine(med.id)} className="text-red-600 hover:text-red-900">Remove</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Lab Tests Section */}
        <div className="space-y-4">
          <h3 className="text-lg font-semibold text-gray-700">Add Lab Test</h3>
          <MedicalAutocomplete 
            type="test" 
            placeholder="Search lab tests (e.g., CBC)..."
            onSelect={handleTestSelect} 
          />
          
          {tests.length > 0 && (
            <div className="mt-4 border rounded-lg overflow-hidden">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Test Name</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Category</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Action</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {tests.map(test => (
                    <tr key={test.id}>
                      <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900">{test.testName}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">{test.category}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-right text-sm font-medium">
                        <button onClick={() => removeTest(test.id)} className="text-red-600 hover:text-red-900">Remove</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

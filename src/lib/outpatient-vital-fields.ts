export const vitalFields = [
  { key: 'temperature', label: 'Temperature (°C)', min: 0, max: 100, step: 0.1 },
  { key: 'pulse', label: 'Pulse (beats/min)', min: 0, max: 1000, step: 1 },
  { key: 'respiration', label: 'Respiration (breaths/min)', min: 0, max: 1000, step: 1 },
  { key: 'spo2', label: 'Oxygen saturation (%)', min: 0, max: 100, step: 0.1 },
  { key: 'systolic', label: 'Systolic blood pressure (mmHg)', min: 0, max: 1000, step: 1 },
  { key: 'diastolic', label: 'Diastolic blood pressure (mmHg)', min: 0, max: 1000, step: 1 },
  { key: 'heightCm', label: 'Height (cm)', min: 0.1, max: 300, step: 0.1 },
  { key: 'weightKg', label: 'Weight (kg)', min: 0.1, max: 1000, step: 0.1 },
] as const;

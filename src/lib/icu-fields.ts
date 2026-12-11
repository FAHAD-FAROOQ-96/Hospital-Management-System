export const icuFields = [
  { key: 'temperature', label: 'Temperature (°C)', max: 100, step: 0.1 },
  { key: 'pulse', label: 'Pulse (beats/min)', max: 1000, step: 1 },
  { key: 'respiration', label: 'Respiration (breaths/min)', max: 1000, step: 1 },
  { key: 'spo2', label: 'Oxygen saturation (%)', max: 100, step: 0.1 },
  { key: 'systolic', label: 'Systolic pressure (mmHg)', max: 1000, step: 1 },
  { key: 'diastolic', label: 'Diastolic pressure (mmHg)', max: 1000, step: 1 },
] as const;
export type IcuMeasurements = Partial<Record<typeof icuFields[number]['key'], number>>;

import type {
  LabParameterDefinition,
  LabTestDefinition,
  RangeContext,
  ReferenceRange,
  ResultFlag,
} from '@/types/labTest.types';

function fixedRange(low: number, high: number, unit: string): (ctx: RangeContext) => ReferenceRange {
  return () => ({ low, high, label: `${formatNum(low)}–${formatNum(high)} ${unit}` });
}

function formatNum(n: number): string {
  return n >= 1000 ? n.toLocaleString('en-US') : String(n);
}

function param(
  key: string,
  label: string,
  unit: string,
  low: number,
  high: number,
  decimalPlaces = 1,
): LabParameterDefinition {
  return { key, label, unit, decimalPlaces, getRange: fixedRange(low, high, unit) };
}

const CBC_PARAMETERS: LabParameterDefinition[] = [
  param('hemoglobin', 'Hemoglobin', 'g/dL', 13, 17),
  param('wbc', 'WBC', '/µL', 4000, 11000, 0),
  param('rbc', 'RBC', 'million/µL', 4.5, 5.9, 2),
  param('platelets', 'Platelets', '/µL', 150000, 450000, 0),
  param('hematocrit', 'Hematocrit', '%', 40, 50),
  param('neutrophils', 'Neutrophils', '%', 40, 70),
  param('lymphocytes', 'Lymphocytes', '%', 20, 40),
];

const GLUCOSE_RANGES: Record<string, { low: number; high: number }> = {
  Fasting: { low: 70, high: 100 },
  Random: { low: 70, high: 140 },
};

const GLUCOSE_PARAMETERS: LabParameterDefinition[] = [
  {
    key: 'bloodGlucose',
    label: 'Blood Glucose',
    unit: 'mg/dL',
    decimalPlaces: 0,
    getRange: (ctx) => {
      const range = GLUCOSE_RANGES[ctx.sampleType ?? 'Fasting'] ?? GLUCOSE_RANGES.Fasting;
      return { ...range, label: `${range.low}–${range.high} mg/dL (${ctx.sampleType ?? 'Fasting'})` };
    },
  },
];

const LFT_PARAMETERS: LabParameterDefinition[] = [
  param('alt', 'ALT (SGPT)', 'U/L', 7, 56, 0),
  param('ast', 'AST (SGOT)', 'U/L', 10, 40, 0),
  param('alp', 'ALP', 'U/L', 44, 147, 0),
  param('totalBilirubin', 'Total Bilirubin', 'mg/dL', 0.1, 1.2),
  param('directBilirubin', 'Direct Bilirubin', 'mg/dL', 0.0, 0.3),
  param('albumin', 'Albumin', 'g/dL', 3.5, 5.0),
  param('totalProtein', 'Total Protein', 'g/dL', 6.0, 8.3),
];

export const LAB_TEST_DEFINITIONS: Record<string, LabTestDefinition> = {
  CBC: {
    key: 'CBC',
    title: 'Complete Blood Count (CBC)',
    parameters: CBC_PARAMETERS,
  },
  GLUCOSE: {
    key: 'GLUCOSE',
    title: 'Blood Glucose Test',
    sampleTypeOptions: ['Fasting', 'Random'],
    parameters: GLUCOSE_PARAMETERS,
  },
  LFT: {
    key: 'LFT',
    title: 'Liver Function Test (LFT)',
    parameters: LFT_PARAMETERS,
  },
};

export function computeFlag(
  rawValue: string,
  range: ReferenceRange,
): ResultFlag {
  if (rawValue.trim() === '') return 'PENDING';
  const value = Number(rawValue);
  if (Number.isNaN(value)) return 'PENDING';
  if (value < range.low) return 'LOW';
  if (value > range.high) return 'HIGH';
  return 'NORMAL';
}

export function isValidNumber(rawValue: string): boolean {
  if (rawValue.trim() === '') return true; // empty is allowed for drafts
  return !Number.isNaN(Number(rawValue)) && Number(rawValue) >= 0;
}

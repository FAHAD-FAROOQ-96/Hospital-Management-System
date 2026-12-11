import type { ResultFlag, ResultType } from '@/types/lab-template.types';

interface FlagInput {
  resultType: ResultType;
  value: string;
  refLow: number | null;
  refHigh: number | null;
  referenceRange: string | null; // for POSITIVE_NEGATIVE / DROPDOWN, treated as the "expected normal" value
}

export function computeFlag({ resultType, value, refLow, refHigh, referenceRange }: FlagInput): ResultFlag {
  if (value.trim() === '') return 'NA';

  if (resultType === 'NUMBER') {
    if (refLow == null || refHigh == null) return 'NA';
    const num = Number(value);
    if (Number.isNaN(num)) return 'NA';
    if (num < refLow) return 'LOW';
    if (num > refHigh) return 'HIGH';
    return 'NORMAL';
  }

  if (resultType === 'POSITIVE_NEGATIVE' || resultType === 'DROPDOWN') {
    if (!referenceRange) return 'NA';
    return value.trim().toLowerCase() === referenceRange.trim().toLowerCase() ? 'NORMAL' : 'ABNORMAL';
  }

  return 'NA';
}

export function isValidResultValue(resultType: ResultType, value: string, options?: string | null): boolean {
  if (value.trim() === '') return true; // empty allowed for drafts
  if (resultType === 'NUMBER') return Number.isFinite(Number(value));
  if (resultType === 'POSITIVE_NEGATIVE') {
    const v = value.trim().toLowerCase();
    return v === 'positive' || v === 'negative';
  }
  if (resultType === 'DROPDOWN' && options) {
    const allowed = options.split(',').map(o => o.trim().toLowerCase());
    return allowed.includes(value.trim().toLowerCase());
  }
  return true;
}

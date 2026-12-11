import { OutpatientError } from '@/lib/outpatient-errors';

export function numericQuery<Key extends string>(request: Request, ...keys: Key[]) {
  const query = new URL(request.url).searchParams;
  const result: Partial<Record<Key, number>> = {};
  for (const key of keys) {
    if (!query.has(key)) continue;
    const value = Number(query.get(key));
    if (!Number.isSafeInteger(value) || value < 1) throw new OutpatientError(`Enter a valid ${key} number.`, 400);
    result[key] = value;
  }
  return result;
}

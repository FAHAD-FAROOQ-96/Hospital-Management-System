import { hospitalTimeZone } from '@/modules/appointment/calendar';

export const input = 'block w-full rounded border bg-white p-2 text-gray-900';
export const primary = 'rounded bg-blue-700 px-4 py-2 text-sm text-white disabled:opacity-50';
export const panel = 'space-y-3 rounded border bg-white p-4';

export type Patient = { id: number; firstName: string | null; lastName: string | null };
type WardIdentity = { id: number; name: string; kind: string };
export type Bed = { id: number; label: string; enabled: boolean; occupancy?: object | null };
export type Ward = WardIdentity & { beds: Bed[] };
export type Board = { doctors: { id: number; name: string | null }[]; wards: Ward[]; stays: Stay[] };
export type Stay = {
  id: number; patient: Patient; doctor: { id: number; name: string | null } | null; arrivedAt: string; admittedAt?: string | null;
  endedAt?: string | null; source: string; status: string; arrivalReason?: string | null; priority?: number | null;
  occupancy: { bed: Bed & { ward: WardIdentity } } | null;
  events?: { id: number; actorName: string; kind: string; note: string | null; data: string | null; createdAt: string }[];
};

export const statusLabel = (status: string) => status.replaceAll('_', ' ').toLowerCase().replace(/^./, first => first.toUpperCase());
export const patientLabel = (patient: Patient) => [patient.firstName, patient.lastName].filter(Boolean).join(' ') || `Patient ${patient.id}`;
export const careTime = (timestamp: string) => new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium', timeStyle: 'short', timeZone: hospitalTimeZone }).format(new Date(timestamp));

export async function careJson<T>(path: string, method = 'GET', data?: object): Promise<T> {
  const response = await fetch(path, { method, ...(data ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : {}) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'Unable to complete this request.');
  return result;
}

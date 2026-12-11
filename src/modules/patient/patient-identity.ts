export function normalizeCnic(value: string | null | undefined): string | null {
  const digits = value?.trim().replace(/[ -]/g, '');
  return digits && /^\d{13}$/.test(digits) ? digits : null;
}

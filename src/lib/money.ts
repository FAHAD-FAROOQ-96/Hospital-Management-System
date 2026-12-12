export function formatPkr(amountMinor: number) {
  return new Intl.NumberFormat('en-PK', {
    style: 'currency', currency: 'PKR', minimumFractionDigits: 2, maximumFractionDigits: 2,
  }).format(amountMinor / 100);
}

export function parseMinor(value: unknown) {
  if (typeof value !== 'string' || !/^\d{1,8}(\.\d{1,2})?$/.test(value.trim())) return null;
  const [whole, decimals = ''] = value.trim().split('.');
  return Number(whole) * 100 + Number(decimals.padEnd(2, '0'));
}

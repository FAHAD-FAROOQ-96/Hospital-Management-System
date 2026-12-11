'use client';

export default function PrintButton({ label = 'Print receipt' }: { label?: string }) {
  return <button type="button" className="rounded bg-blue-700 px-4 py-2 text-white print:hidden" onClick={() => window.print()}>{label}</button>;
}

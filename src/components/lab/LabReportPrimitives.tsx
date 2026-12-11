import type { ResultFlag } from '@/types/labTest.types';

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 mb-4">
      <h2 className="text-xs font-bold uppercase tracking-widest text-teal-700 whitespace-nowrap">
        {children}
      </h2>
      <div className="flex-1 h-px bg-teal-200" />
    </div>
  );
}

export function InfoRow({ label, value }: { label: string; value?: string | number | null }) {
  return (
    <div className="flex gap-1 text-sm">
      <span className="font-semibold text-gray-600 min-w-[150px] shrink-0">{label}:</span>
      <span className="text-black">{value || '—'}</span>
    </div>
  );
}

const FLAG_STYLES: Record<ResultFlag, string> = {
  NORMAL: 'bg-emerald-100 text-emerald-800',
  LOW: 'bg-amber-100 text-amber-800',
  HIGH: 'bg-red-100 text-red-800',
  PENDING: 'bg-gray-100 text-gray-400',
};

const FLAG_LABELS: Record<ResultFlag, string> = {
  NORMAL: 'Normal',
  LOW: 'Low',
  HIGH: 'High',
  PENDING: '—',
};

export function FlagBadge({ flag }: { flag: ResultFlag }) {
  return (
    <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${FLAG_STYLES[flag]}`}>
      {FLAG_LABELS[flag]}
    </span>
  );
}

export function StatusPill({ status }: { status: 'DRAFT' | 'COMPLETED' }) {
  const style =
    status === 'COMPLETED'
      ? 'bg-teal-100 text-teal-800 border-teal-200'
      : 'bg-amber-50 text-amber-700 border-amber-200';
  return (
    <span className={`px-3 py-1 rounded-full text-xs font-semibold border ${style}`}>
      {status === 'COMPLETED' ? 'Completed' : 'Draft'}
    </span>
  );
}

export function LoadingSkeleton() {
  return (
    <div className="min-h-screen bg-gray-100 flex items-center justify-center p-6">
      <div className="bg-white rounded-xl shadow-lg w-full max-w-4xl p-10 space-y-6 animate-pulse">
        <div className="h-16 bg-gray-200 rounded-lg" />
        <div className="grid grid-cols-2 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-5 bg-gray-200 rounded" />
          ))}
        </div>
        <div className="h-64 bg-gray-200 rounded-lg" />
      </div>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="min-h-screen bg-gray-100 flex items-center justify-center p-6">
      <div className="bg-white rounded-xl shadow-lg p-10 max-w-md text-center space-y-4">
        <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto">
          <svg className="w-8 h-8 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
            />
          </svg>
        </div>
        <h2 className="text-xl font-bold text-black">Failed to Load Report</h2>
        <p className="text-gray-500 text-sm">{message}</p>
        <button
          onClick={onRetry}
          className="px-5 py-2 bg-teal-600 text-white rounded-lg font-medium hover:bg-teal-700 transition-colors"
        >
          Retry
        </button>
      </div>
    </div>
  );
}

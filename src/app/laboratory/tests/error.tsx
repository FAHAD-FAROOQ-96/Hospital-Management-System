'use client';

export default function LaboratoryTestsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-3xl rounded-2xl border border-red-200 bg-red-50 p-6 text-red-700 shadow-sm mt-6">
      <p className="text-lg font-semibold">Unable to load laboratory requests</p>
      <p className="mt-2 text-sm">{error.message || 'An unexpected error occurred.'}</p>
      <div className="mt-4 flex gap-3">
        <button
          onClick={reset}
          className="inline-flex rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-500"
        >
          Try Again
        </button>
        <a
          href="/laboratory/tests"
          className="inline-flex rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
        >
          Refresh Page
        </a>
      </div>
    </div>
  );
}

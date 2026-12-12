import Link from 'next/link';
import { managers } from '@/lib/hospital-operations';
import { OutpatientError } from '@/lib/outpatient-errors';
import { readDuplicateReview, registryId } from '@/lib/patient-merge';
import { requireRole } from '@/lib/server-auth';
import DuplicateDesk from './DuplicateDesk';

export default async function DuplicatesPage({ searchParams }: { searchParams: Promise<{ source?: string; target?: string }> }) {
  const { user } = await requireRole(...managers);
  const { source, target } = await searchParams;
  const sourceId = source ? registryId.safeParse(Number(source)) : null;
  const targetId = target ? registryId.safeParse(Number(target)) : null;
  let result: Awaited<ReturnType<typeof readDuplicateReview>> | null = null;
  let error = '';
  if (sourceId?.success === false || targetId?.success === false || (targetId && !sourceId)) {
    error = 'Enter valid patient numbers.';
  } else {
    try {
      result = await readDuplicateReview(user, sourceId?.data, targetId?.data);
    } catch (problem) {
      if (!(problem instanceof OutpatientError)) throw problem;
      error = problem.message;
    }
  }

  return <main className="mx-auto max-w-6xl space-y-4 bg-slate-50 p-6 text-slate-900">
    <header className="space-y-1">
      <Link href="/registry" className="text-blue-700 underline">Patient registry</Link>
      <h1 className="text-2xl font-bold">Patient duplicate review</h1>
    </header>
    <form action="/registry/duplicates" className="flex flex-wrap items-end gap-3 rounded border bg-white p-4">
      <label className="text-sm">Patient number to review
        <input className="block rounded border p-2" type="number" name="source" defaultValue={source} min="1" required />
      </label>
      <label className="text-sm">Patient number to keep (optional)
        <input className="block rounded border p-2" type="number" name="target" defaultValue={target} min="1" />
      </label>
      <button className="rounded bg-blue-700 px-4 py-2 text-white">Find or compare records</button>
    </form>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {result && <DuplicateDesk key={source + ':' + target + ':' + (result.kind === 'comparison' ? result.reviewToken : result.kind)} result={result} />}
  </main>;
}

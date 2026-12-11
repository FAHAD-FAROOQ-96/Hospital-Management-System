import { Prisma, type LabTestRequestStatus } from '@prisma/client';
import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSession, requireDoctor } from '@/lib/server-auth';
import { ensureDoctorProfileForUser } from '@/modules/appointment/appointment.queries';
import prisma from '@/lib/dbConnect';

type LabResultRow = {
  id: number;
  testName: string;
  textResult: string | null;
  status: string;
  requestedAt: Date;
  completedAt: Date | null;
  resultDate: Date | null;
  followUpDate: Date | null;
  resultNotes: string | null;
  reportRevisions: { version: number }[];
  prescription?: {
    appointment?: {
      firstName?: string | null;
      lastName?: string | null;
      phone?: string | null;
    } | null;
  } | null;
};

const statusStyles: Record<string, string> = {
  PENDING: 'bg-yellow-100 text-yellow-800',
  SAMPLE_COLLECTED: 'bg-cyan-100 text-cyan-800',
  IN_PROGRESS: 'bg-blue-100 text-blue-800',
  COMPLETED: 'bg-green-100 text-green-800',
  CANCELLED: 'bg-red-100 text-red-800',
};

const statusOptions = ['ALL', 'PENDING', 'SAMPLE_COLLECTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'];

function ErrorState({ message }: { message: string }) {
  return (
    <div className="mx-auto max-w-3xl rounded-2xl border border-red-200 bg-red-50 p-6 text-red-700 shadow-sm">
      <p className="text-lg font-semibold">Unable to load lab results</p>
      <p className="mt-2 text-sm">{message}</p>
      <a href="/doctor/lab-results" className="mt-4 inline-flex rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-500">
        Refresh
      </a>
    </div>
  );
}

function TableSkeleton() {
  return (
    <div className="mt-6 space-y-3">
      {Array.from({ length: 5 }).map((_, index) => (
        <div key={index} className="grid grid-cols-2 gap-3 rounded-xl border border-gray-200 bg-white p-4 md:grid-cols-7">
          {Array.from({ length: 7 }).map((__, inner) => (
            <div key={inner} className="h-4 animate-pulse rounded bg-gray-200" />
          ))}
        </div>
      ))}
    </div>
  );
}

async function DoctorLabResultsTable({
  doctorId,
  page,
  q,
  status,
}: {
  doctorId: number;
  page: number;
  q: string;
  status: string;
}) {
  const limit = 10;

  const where: Prisma.LabTestRequestWhereInput = {
    doctorId,
  };

  if (status !== 'ALL') {
    where.status = status as LabTestRequestStatus;
  }

  if (q) {
    where.OR = [
      { testName: { contains: q } },
      {
        prescription: {
          appointment: {
            OR: [
              { firstName: { contains: q } },
              { lastName: { contains: q } },
              { phone: { contains: q } },
            ],
          },
        },
      },
    ];
  }

  let results: LabResultRow[] = [];
  let total = 0;

  try {
    const [rows, count] = await Promise.all([
      prisma.labTestRequest.findMany({
        where,
        orderBy: { requestedAt: 'desc' },
        include: {
          reportRevisions: { take: 1, orderBy: { version: 'desc' }, select: { version: true } },
          prescription: {
            include: { appointment: true },
          },
        },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.labTestRequest.count({ where }),
    ]);

    results = rows as LabResultRow[];
    total = count;
  } catch (error) {
    console.error('[doctor/lab-results/page] Error loading lab results:', error);
    return <ErrorState message="The lab results page could not be loaded right now." />;
  }

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);

  return (
    <>
      <div className="mt-6 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-[900px] w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">Patient</th>
                <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">Test</th>
                <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">Result</th>
                <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">Result Date</th>
                <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">Follow-up Date</th>
                <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">Lab Notes</th>
                <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">Status</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-200 bg-white">
              {results.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-14 text-center">
                    <div className="flex flex-col items-center justify-center gap-3">
                      <div className="text-4xl">🧪</div>
                      <div>
                        <p className="text-lg font-semibold text-gray-700">No lab results match your filters</p>
                        <p className="mt-1 text-sm text-gray-500">Try adjusting your search criteria.</p>
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                results.map((result) => {
                  const patientName = [result.prescription?.appointment?.firstName, result.prescription?.appointment?.lastName].filter(Boolean).join(' ') || 'Unknown patient';
                  const statusClass = statusStyles[result.status] ?? 'bg-gray-100 text-gray-700';
                  const resultDate = result.completedAt ?? result.requestedAt;

                  return (
                    <tr key={result.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 text-sm text-gray-700">{patientName}</td>
                      <td className="px-6 py-4 text-sm text-gray-700">{result.testName}</td>
                      <td className="px-6 py-4 text-sm text-gray-700">{result.reportRevisions[0] ? `Corrected v${result.reportRevisions[0].version}` : result.status === 'COMPLETED' ? result.textResult || '—' : '—'}</td>
                      <td className="px-6 py-4 text-sm text-gray-700">
                        {result.resultDate ? new Date(result.resultDate).toLocaleDateString([], {
                          day: '2-digit', month: 'short', year: 'numeric'
                        }) : '—'}
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-700">
                        {result.status === 'COMPLETED' && result.followUpDate ? new Date(result.followUpDate).toLocaleDateString([], {
                          day: '2-digit', month: 'short', year: 'numeric'
                        }) : '—'}
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-700 max-w-xs truncate">{result.status === 'COMPLETED' && !result.reportRevisions.length ? result.resultNotes || '—' : '—'}</td>
                      <td className="px-6 py-4 text-sm">
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusClass}`}>
                          {result.status}
                        </span>
                        {result.status === 'COMPLETED' && <a className="ml-2 text-blue-700 underline" href={`/doctor/lab-results/${result.id}`}>Report</a>}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {total > 0 && totalPages > 1 && (
          <div className="flex flex-col gap-3 border-t border-gray-200 bg-gray-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-gray-500">
              Showing <span className="font-medium text-gray-700">{(safePage - 1) * limit + 1}</span> to <span className="font-medium text-gray-700">{Math.min(safePage * limit, total)}</span> of {total}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <a href={safePage <= 1 ? '#!' : `/doctor/lab-results?page=${safePage - 1}${q ? `&q=${encodeURIComponent(q)}` : ''}${status !== 'ALL' ? `&status=${status}` : ''}`} className={`rounded-lg border px-3 py-1.5 text-sm font-medium ${safePage <= 1 ? 'pointer-events-none border-gray-200 bg-gray-100 text-gray-400' : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'}`}>
                Prev
              </a>
              <span className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-sm font-medium text-sky-700">
                {safePage} / {totalPages}
              </span>
              <a href={safePage >= totalPages ? '#!' : `/doctor/lab-results?page=${safePage + 1}${q ? `&q=${encodeURIComponent(q)}` : ''}${status !== 'ALL' ? `&status=${status}` : ''}`} className={`rounded-lg border px-3 py-1.5 text-sm font-medium ${safePage >= totalPages ? 'pointer-events-none border-gray-200 bg-gray-100 text-gray-400' : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'}`}>
                Next
              </a>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

export default async function DoctorLabResultsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string; status?: string }>;
}) {
  await requireDoctor();

  const session = await getSession();
  if (!session?.user) return null;

  const params = await searchParams;
  const doctor = await ensureDoctorProfileForUser(session.user.id, session.user.name);
  const doctorId = doctor?.id;

  if (!doctorId) {
    redirect('/unauthorized');
  }

  const page = Math.max(1, Number(params.page ?? '1'));
  const q = (params.q ?? '').trim();
  const status = params.status ?? 'ALL';

  return (
    <div className="mx-auto max-w-6xl p-4 sm:p-6">
      <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Lab Results</h1>
          <Link className="text-blue-700 underline" href="/lab/critical">Outstanding critical results</Link>
          <p className="mt-1 text-sm text-gray-500">Your patient results and test history.</p>
        </div>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
        <form method="get" className="grid gap-3 md:grid-cols-[minmax(0,1.3fr)_minmax(160px,0.8fr)_auto]">
          <input
            type="text"
            name="q"
            defaultValue={q}
            placeholder="Search patient, test, or phone..."
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm text-gray-900 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
          />

          <select
            name="status"
            defaultValue={status}
            className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm text-gray-900 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
          >
            {statusOptions.map((option) => (
              <option key={option} value={option}>{option === 'ALL' ? 'All Status' : option.replace(/_/g, ' ')}</option>
            ))}
          </select>

          <div className="flex gap-2">
            <button type="submit" className="flex-1 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-sky-500">
              Search
            </button>
            <a href="/doctor/lab-results" className="inline-flex items-center justify-center rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50">
              Clear
            </a>
          </div>
        </form>
      </div>

      <Suspense fallback={<TableSkeleton />}>
        <DoctorLabResultsTable doctorId={doctorId} page={page} q={q} status={status} />
      </Suspense>
    </div>
  );
}

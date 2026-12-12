import { Prisma, type LabTestRequestStatus } from '@prisma/client';
import Link from 'next/link';
import { Suspense } from 'react';
import prisma from '@/lib/dbConnect';
import { requireRole } from '@/lib/server-auth';

type LabRequestRow = {
  id: number;
  patientId: number;
  testName: string;
  priority: string;
  status: string;
  requestedAt: Date;
  prescriptionId: number;
  doctorId: number;
  doctor?: {
    id?: number;
    name?: string | null;
    department?: string | null;
    specialization?: string | null;
    user?: {
      employee?: {
        empId: string;
      } | null;
    } | null;
  } | null;
  prescription?: {
    appointment?: {
      firstName?: string | null;
      lastName?: string | null;
      age?: number | null;
      gender?: string | null;
      phone?: string | null;
      cnic?: string | null;
      location?: string | null;
      appointmentDate?: Date | null;
      appointmentTime?: string | null;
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

const priorityStyles: Record<string, string> = {
  ROUTINE: 'bg-slate-100 text-slate-700',
  URGENT: 'bg-orange-100 text-orange-800',
  STAT: 'bg-red-100 text-red-800',
};

const statusOptions = ['ALL', 'PENDING', 'SAMPLE_COLLECTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'];
const priorityOptions = ['ALL', 'ROUTINE', 'URGENT', 'STAT'];

function ErrorState({ message }: { message: string }) {
  return (
    <div className="mx-auto max-w-3xl rounded-2xl border border-red-200 bg-red-50 p-6 text-red-700 shadow-sm">
      <p className="text-lg font-semibold">Unable to load laboratory requests</p>
      <p className="mt-2 text-sm">{message}</p>
      <a href="/laboratory/tests" className="mt-4 inline-flex rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-500">
        Refresh
      </a>
    </div>
  );
}

function TableSkeleton() {
  return (
    <div className="mt-6 space-y-3">
      {Array.from({ length: 5 }).map((_, index) => (
        <div key={index} className="grid grid-cols-2 gap-3 rounded-xl border border-gray-200 bg-white p-4 md:grid-cols-6">
          {Array.from({ length: 6 }).map((__, inner) => (
            <div key={inner} className="h-4 animate-pulse rounded bg-gray-200" />
          ))}
        </div>
      ))}
    </div>
  );
}

async function LaboratoryRequestsTable({
  page,
  q,
  status,
  priority,
}: {
  page: number;
  q: string;
  status: string;
  priority: string;
}) {
  const limit = 10;
  const where: Prisma.LabTestRequestWhereInput = {};

  if (status !== 'ALL') {
    where.status = status as LabTestRequestStatus;
  }
  if (priority !== 'ALL') {
    where.priority = priority;
  }
  if (q) {
    where.OR = [
      { testName: { contains: q } },
      { specimen: { identifier: { contains: q } } },
      { doctor: { name: { contains: q } } },
      {
        prescription: {
          appointment: {
            OR: [
              { firstName: { contains: q } },
              { lastName: { contains: q } },
              { phone: { contains: q } },
              { cnic: { contains: q } },
            ],
          },
        },
      },
    ];
  }

  let requests: LabRequestRow[] = [];
  let total = 0;

  try {
    const [rows, count] = await Promise.all([
      prisma.labTestRequest.findMany({
        where,
        orderBy: { requestedAt: 'desc' },
        include: {
          patient: true,
          doctor: {
            include: {
              user: {
                include: { employee: true },
              },
            },
          },
          prescription: {
            include: { appointment: true },
          },
        },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.labTestRequest.count({ where }),
    ]);

    requests = rows as LabRequestRow[];
    total = count;
  } catch (error) {
    console.error('[laboratory/tests/page] Error loading lab requests:', error);
    throw error;
  }

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);

  return (
    <>
      <div className="mt-6 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-[1300px] w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">Request ID</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">Patient ID</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">Patient Name</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">Age</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">Gender</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">Phone</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">CNIC</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">Address</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">Doctor Name</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">Employee ID</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">Department</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">Specialization</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">Test</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">Priority</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">Status</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">Requested Time</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-200 bg-white">
              {requests.length === 0 ? (
                <tr>
                  <td colSpan={17} className="px-6 py-14 text-center">
                    <div className="flex flex-col items-center justify-center gap-3">
                      <div className="text-4xl">🧪</div>
                      <div>
                        <p className="text-lg font-semibold text-gray-700">No laboratory requests found</p>
                        <p className="mt-1 text-sm text-gray-500">Try a different search, status, or priority.</p>
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                requests.map((request) => {
                  const appointment = request.prescription?.appointment;
                  const patientName = [appointment?.firstName, appointment?.lastName].filter(Boolean).join(' ') || 'Unknown patient';
                  const doctorName = request.doctor?.name ?? 'Unknown doctor';
                  const doctorEmployeeId = request.doctor?.user?.employee?.empId ?? '—';
                  const doctorDepartment = request.doctor?.department ?? '—';
                  const doctorSpecialization = request.doctor?.specialization ?? '—';
                  const statusClass = statusStyles[request.status] ?? 'bg-gray-100 text-gray-700';
                  const priorityClass = priorityStyles[request.priority] ?? 'bg-gray-100 text-gray-700';

                  return (
                    <tr key={request.id} className="hover:bg-gray-50">
                      <td className="px-4 py-4 text-sm font-semibold text-gray-900">LAB-{request.id}</td>
                      <td className="px-4 py-4 text-sm text-gray-700">{request.patientId}</td>
                      <td className="px-4 py-4 text-sm text-gray-700">{patientName}</td>
                      <td className="px-4 py-4 text-sm text-gray-700">{appointment?.age ?? '—'}</td>
                      <td className="px-4 py-4 text-sm text-gray-700">{appointment?.gender ?? '—'}</td>
                      <td className="px-4 py-4 text-sm text-gray-700">{appointment?.phone ?? '—'}</td>
                      <td className="px-4 py-4 text-sm text-gray-700">{appointment?.cnic ?? '—'}</td>
                      <td className="px-4 py-4 text-sm text-gray-700 max-w-[180px] truncate">{appointment?.location ?? '—'}</td>
                      <td className="px-4 py-4 text-sm text-gray-700">{doctorName}</td>
                      <td className="px-4 py-4 text-sm text-gray-700">{doctorEmployeeId}</td>
                      <td className="px-4 py-4 text-sm text-gray-700">{doctorDepartment}</td>
                      <td className="px-4 py-4 text-sm text-gray-700">{doctorSpecialization}</td>
                      <td className="px-4 py-4 text-sm text-gray-700">{request.testName}</td>
                      <td className="px-4 py-4 text-sm">
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${priorityClass}`}>
                          {request.priority}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-sm">
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusClass}`}>
                          {request.status}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-sm text-gray-700">
                        {new Date(request.requestedAt).toLocaleString([], {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </td>
                      <td className="px-4 py-4 text-sm">
                        <div className="flex min-w-[150px] flex-col gap-2">
                          <Link href={request.status === "COMPLETED" ? `/lab/requests/${request.id}/report` : `/lab/requests/${request.id}`} className="inline-flex items-center justify-center rounded-md bg-sky-600 px-3 py-1.5 font-medium text-white transition hover:bg-sky-500">
                            Result
                          </Link>
                        </div>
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
              <a href={safePage <= 1 ? '#!' : `/laboratory/tests?page=${safePage - 1}${q ? `&q=${encodeURIComponent(q)}` : ''}${status !== 'ALL' ? `&status=${status}` : ''}${priority !== 'ALL' ? `&priority=${priority}` : ''}`} className={`rounded-lg border px-3 py-1.5 text-sm font-medium ${safePage <= 1 ? 'pointer-events-none border-gray-200 bg-gray-100 text-gray-400' : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'}`}>
                Prev
              </a>
              <span className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-sm font-medium text-sky-700">
                {safePage} / {totalPages}
              </span>
              <a href={safePage >= totalPages ? '#!' : `/laboratory/tests?page=${safePage + 1}${q ? `&q=${encodeURIComponent(q)}` : ''}${status !== 'ALL' ? `&status=${status}` : ''}${priority !== 'ALL' ? `&priority=${priority}` : ''}`} className={`rounded-lg border px-3 py-1.5 text-sm font-medium ${safePage >= totalPages ? 'pointer-events-none border-gray-200 bg-gray-100 text-gray-400' : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'}`}>
                Next
              </a>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

export default async function LaboratoryTestsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string; status?: string; priority?: string }>;
}) {
  await requireRole('ADMIN', 'SUPER_ADMIN', 'LAB_TECHNICIAN');

  const params = await searchParams;
  const page = Math.max(1, Number(params.page ?? '1'));
  const q = (params.q ?? '').trim();
  const status = params.status ?? 'ALL';
  const priority = params.priority ?? 'ALL';

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6">
      <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Laboratory Test Requests</h1>
          <Link className="text-blue-700 underline" href="/lab/critical">Outstanding critical results</Link>
          <Link className="ml-4 text-blue-700 underline" href="/blood-bank">Blood bank</Link>
          <p className="mt-1 text-sm text-gray-500">Monitor pending, in-progress, and completed test requests.</p>
        </div>
        <Link className="text-blue-700 underline" href="/external-labs">External lab orders</Link>
        <Link
          href="/laboratory/reports"
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500"
        >
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          Reports
        </Link>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
        <form method="get" className="grid gap-3 md:grid-cols-[minmax(0,1.5fr)_repeat(2,minmax(150px,1fr))_auto]">
          <input
            type="text"
            name="q"
            defaultValue={q}
            placeholder="Search patient, test, specimen ID, phone or CNIC"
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

          <select
            name="priority"
            defaultValue={priority}
            className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm text-gray-900 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
          >
            {priorityOptions.map((option) => (
              <option key={option} value={option}>{option === 'ALL' ? 'All Priority' : option}</option>
            ))}
          </select>

          <div className="flex gap-2">
            <button type="submit" className="flex-1 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-sky-500">
              Search
            </button>
            <a href="/laboratory/tests" className="inline-flex items-center justify-center rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50">
              Clear
            </a>
          </div>
        </form>
      </div>

      <Suspense fallback={<TableSkeleton />}>
        <LaboratoryRequestsTable page={page} q={q} status={status} priority={priority} />
      </Suspense>
    </div>
  );
}

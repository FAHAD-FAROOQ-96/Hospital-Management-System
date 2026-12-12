import SupplyRequestDecision from '@/components/SupplyRequestDecision';
import { PrismaClient } from '@prisma/client';
import Link from 'next/link';
import { requireAdmin } from '@/lib/server-auth';

const prisma = new PrismaClient();

export default async function AdminMedicineRequestsPage({ searchParams }) {
  await requireAdmin();
  // Await searchParams for Next.js 15+ compatibility
  const params = await searchParams;
  const statusFilter = params?.status || 'ALL';

  const whereClause = statusFilter !== 'ALL' ? { status: statusFilter } : {};

  const requests = await prisma.medicineRequest.findMany({
    where: whereClause,
    orderBy: { createdAt: 'desc' },
  });

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Admin Medicine Requests</h1>
      </div>

      {/* Filter Section */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden mb-6 p-4 flex gap-4 items-center">
        <span className="font-medium text-gray-700">Filter by Status:</span>
        <div className="flex gap-2">
          <Link 
            href="/admin/medicine-requests"
            className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${statusFilter === 'ALL' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
          >
            All
          </Link>
          <Link 
            href="/admin/medicine-requests?status=PENDING"
            className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${statusFilter === 'PENDING' ? 'bg-yellow-500 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
          >
            Pending
          </Link>
          <Link 
            href="/admin/medicine-requests?status=APPROVED"
            className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${statusFilter === 'APPROVED' ? 'bg-green-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
          >
            Approved
          </Link>
          <Link 
            href="/admin/medicine-requests?status=REJECTED"
            className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${statusFilter === 'REJECTED' ? 'bg-red-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
          >
            Rejected
          </Link>
        </div>
      </div>

      {/* Requests Table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Request ID</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Medicine</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Doctor</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Patient</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Appointment</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Created Date</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {requests.length === 0 ? (
              <tr>
                <td colSpan="7" className="px-6 py-8 text-center text-gray-500">
                  No medicine requests found.
                </td>
              </tr>
            ) : (
              requests.map((request) => (
                <tr key={request.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">REQ-{request.id}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-blue-600">{request.medicineName}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">ID: {request.requestedByDoctor}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">ID: {request.patientId}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">ID: {request.appointmentId}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    {request.status === 'PENDING' && <span className="px-2.5 py-0.5 inline-flex text-xs leading-5 font-semibold rounded-full bg-yellow-100 text-yellow-800">Pending</span>}
                    {request.status === 'APPROVED' && <span className="px-2.5 py-0.5 inline-flex text-xs leading-5 font-semibold rounded-full bg-green-100 text-green-800">Approved</span>}
                    {request.status === 'REJECTED' && <span className="px-2.5 py-0.5 inline-flex text-xs leading-5 font-semibold rounded-full bg-red-100 text-red-800">Rejected</span>}
                    <SupplyRequestDecision id={request.id} kind="medicine" status={request.status} />
                    {request.status === 'COMPLETED' && <span className="px-2.5 py-0.5 inline-flex text-xs leading-5 font-semibold rounded-full bg-blue-100 text-blue-800">Completed</span>}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {new Date(request.createdAt).toLocaleDateString()} {new Date(request.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

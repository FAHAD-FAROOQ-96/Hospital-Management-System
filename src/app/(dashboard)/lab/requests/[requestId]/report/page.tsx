import { getLabReport } from '@/lib/actions/lab-result.actions';
import ReportSafety from './ReportSafety';

const FLAG_STYLES: Record<string, string> = {
  NORMAL: 'bg-emerald-100 text-emerald-800',
  LOW: 'bg-amber-100 text-amber-800',
  HIGH: 'bg-red-100 text-red-800',
  ABNORMAL: 'bg-red-100 text-red-800',
  NA: 'bg-gray-100 text-gray-400',
};

function formatDate(iso: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-PK', { day: '2-digit', month: 'long', year: 'numeric' });
}

export default async function LabReportPage({
  params,
}: {
  params: Promise<{ requestId: string }>;
}) {
  const { requestId } = await params;
  const report = await getLabReport(Number(requestId));

  return (
    <div className="min-h-screen bg-gray-100 py-8 px-4">
      <div className="bg-white max-w-4xl mx-auto shadow-xl rounded-xl overflow-hidden">
        <div className="bg-gradient-to-r from-teal-700 to-teal-600 text-white px-8 py-6">
          <h1 className="text-2xl font-extrabold tracking-tight">{report.testName}</h1>
          <p className="text-teal-100 text-xs mt-1">Laboratory Report</p>
        </div>

        <div className="px-8 py-6 space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
            <div><span className="font-semibold text-gray-600 block">Patient</span>{report.patientName}</div>
            <div><span className="font-semibold text-gray-600 block">Status</span>{report.status}</div>
            <div><span className="font-semibold text-gray-600 block">Result Date</span>{formatDate(report.resultDate)}</div>
            <div><span className="font-semibold text-gray-600 block">Follow-Up</span>{formatDate(report.followUpDate)}</div>
            <div><span className="font-semibold text-gray-600 block">Specimen ID</span>{report.specimenId ?? 'Unrecorded'}</div>
          </div>

          {report.rows.length > 0 ? (
            <div className="overflow-x-auto rounded-xl border border-gray-200">
              <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50">
                <tr>
                  {['Parameter', 'Result', 'Unit', 'Reference Range', 'Flag'].map((h) => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-100">
                {report.rows.map((row) => (
                  <tr key={row.parameterName} className={row.flag === 'HIGH' || row.flag === 'LOW' || row.flag === 'ABNORMAL' ? 'bg-red-50/30' : undefined}>
                    <td className="px-4 py-3 font-semibold text-black">{row.parameterName}</td>
                    <td className="px-4 py-3 text-black">{row.value ?? '—'}</td>
                    <td className="px-4 py-3 text-gray-600">{row.unit || '—'}</td>
                    <td className="px-4 py-3 text-gray-500 whitespace-nowrap">{row.referenceRange || '—'}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${FLAG_STYLES[row.flag ?? 'NA']}`}>
                        {!row.flag || row.flag === 'NA' ? '—' : row.flag}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
              </table>
            </div>
          ) : report.textResult ? (
            <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Test result</p>
              <p className="whitespace-pre-wrap text-sm text-black">{report.textResult}</p>
            </div>
          ) : (
            <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm italic text-gray-500">
              No result values were recorded for this test.
            </div>
          )}

          {report.resultNotes && (
            <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Result Notes</p>
              <p className="text-sm text-black whitespace-pre-wrap">{report.resultNotes}</p>
            </div>
          )}
          {report.status === 'COMPLETED' && <ReportSafety id={Number(requestId)} report={report} />}
        </div>
      </div>
    </div>
  );
}

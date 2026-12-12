import { notFound } from 'next/navigation';
import { recordRead } from '@/lib/record-audit';
import prisma from '@/lib/dbConnect';
import { billingRoles, patientInvoiceScope } from '@/lib/billing';
import { requireRole } from '@/lib/server-auth';
import { formatPkr } from '@/lib/money';
import PrintButton from '@/components/PrintButton';
import { hospitalTimeZone } from '@/modules/appointment/calendar';

export default async function RefundReceipt({ params }: { params: Promise<{ refundId: string }> }) {
  const { user } = await requireRole(...billingRoles, 'PATIENT');
  const id = Number((await params).refundId);
  if (!Number.isSafeInteger(id) || id < 1) notFound();
  const refund = await prisma.invoiceRefund.findUnique({ where: { id, ...(user.role === 'PATIENT' ? { payment: { invoice: patientInvoiceScope(user.id) } } : {}) }, include: { payment: { include: { invoice: true } } } });
  if (!refund) notFound();
  await recordRead(user, 'REFUND_RECEIPT', id);
  return <main className="mx-auto my-6 max-w-xl space-y-4 rounded border bg-white p-6 text-gray-900 print:my-0 print:border-0">
    <header className="border-b pb-3"><h1 className="text-2xl font-bold">Refund receipt #{refund.id}</h1><p>{new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium', timeStyle: 'short', timeZone: hospitalTimeZone }).format(refund.createdAt)}</p></header>
    <p>{refund.payment.invoice.patientName} · Invoice #{refund.payment.invoice.id} · Original payment #{refund.paymentId}</p>
    <dl><dt>Refund amount</dt><dd className="font-semibold">{formatPkr(refund.amountMinor)} · {refund.payment.method}</dd><dt>Type</dt><dd>{refund.kind === 'CREDIT' ? 'Invoice credit' : 'Payment correction'}</dd><dt>Reason</dt><dd className="whitespace-pre-wrap">{refund.reason}</dd>{refund.reference && <><dt>Transaction reference</dt><dd>{refund.reference}</dd></>}</dl>
    <PrintButton label="Print refund receipt" />
  </main>;
}

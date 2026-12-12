import { notFound } from 'next/navigation';
import { recordRead } from '@/lib/record-audit';
import { requireRole } from '@/lib/server-auth';
import { billingRoles, patientInvoiceScope } from '@/lib/billing';
import { invoiceTotals } from '@/lib/billing-balances';
import prisma from '@/lib/dbConnect';
import { formatPkr } from '@/lib/money';
import { hospitalTimeZone } from '@/modules/appointment/calendar';
import PrintButton from '@/components/PrintButton';

export default async function ReceiptPage({ params }: { params: Promise<{ paymentId: string }> }) {
  const { user } = await requireRole(...billingRoles, 'PATIENT');
  const id = Number((await params).paymentId);
  if (!Number.isSafeInteger(id) || id < 1) notFound();
  const payment = await prisma.invoicePayment.findUnique({ where: { id, ...(user.role === 'PATIENT' ? { invoice: patientInvoiceScope(user.id) } : {}) }, include: {
    invoice: { include: { lines: { include: { credits: true } }, payments: { where: { id: { lte: id } }, include: { refunds: true } } } },
  } });
  if (!payment) notFound();
  await recordRead(user, 'PAYMENT_RECEIPT', id);
  const { invoice } = payment;
  const totals = invoiceTotals({ ...invoice,
    lines: invoice.lines.map(line => ({ credits: line.credits.filter(credit => credit.createdAt < payment.createdAt) })),
    payments: invoice.payments.map(row => ({ ...row, refunds: row.refunds.filter(refund => refund.createdAt < payment.createdAt) })),
  });
  return <main className="mx-auto my-6 max-w-xl space-y-5 rounded border bg-white p-6 text-gray-900 print:my-0 print:border-0">
    <header className="border-b pb-3"><h1 className="text-2xl font-bold">Payment receipt #{payment.id}</h1><p>{new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium', timeStyle: 'short', timeZone: hospitalTimeZone }).format(payment.createdAt)}</p></header>
    <div><p>{invoice.patientName}</p><p>Invoice #{invoice.id} · {invoice.careStayId ? `Inpatient episode #${invoice.careStayId}` : `Appointment #${invoice.appointmentId}`}</p></div>
    <table className="w-full"><thead><tr className="border-b text-left"><th>Charge</th><th className="text-right">Amount</th></tr></thead><tbody>{invoice.lines.map(row => <tr key={row.id}><td>{row.description}</td><td className="text-right">{formatPkr(row.amountMinor)}</td></tr>)}</tbody></table>
    <dl className="border-t pt-3"><dt>Invoice total</dt><dd>{formatPkr(invoice.totalMinor)}</dd>{totals.creditMinor > 0 && <><dt>Credits at issue</dt><dd>{formatPkr(totals.creditMinor)}</dd></>}
      <dt>Payment received</dt><dd className="font-semibold">{formatPkr(payment.amountMinor)} · {payment.method}{payment.reference && ' · ' + payment.reference}</dd><dt>Balance after this payment</dt><dd>{formatPkr(totals.balanceMinor)}</dd></dl>
    <PrintButton />
  </main>;
}

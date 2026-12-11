import { notFound } from 'next/navigation';
import { requireRole } from '@/lib/server-auth';
import { billingRoles } from '@/lib/billing';
import prisma from '@/lib/dbConnect';
import { formatPkr } from '@/lib/money';
import { hospitalTimeZone } from '@/modules/appointment/calendar';
import PrintButton from '@/components/PrintButton';

export default async function ReceiptPage({ params }: { params: Promise<{ paymentId: string }> }) {
  const { user } = await requireRole(...billingRoles, 'PATIENT');
  const id = Number((await params).paymentId);
  if (!Number.isSafeInteger(id) || id < 1) notFound();
  const payment = await prisma.invoicePayment.findUnique({ where: { id, ...(user.role === 'PATIENT' ? { invoice: { appointment: { patient: { portalLink: { userId: user.id, enabled: true } } } } } : {}) }, include: { invoice: { include: { lines: true, payments: { where: { id: { lte: id } }, select: { amountMinor: true } } } } } });
  if (!payment) notFound();
  const { invoice } = payment;
  const outstanding = invoice.totalMinor - invoice.payments.reduce((sum, row) => sum + row.amountMinor, 0);
  return <main className="mx-auto my-6 max-w-xl space-y-5 rounded border bg-white p-6 text-gray-900 print:my-0 print:border-0">
    <header className="border-b pb-3"><h1 className="text-2xl font-bold">Payment receipt #{payment.id}</h1><p>{new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium', timeStyle: 'short', timeZone: hospitalTimeZone }).format(payment.createdAt)}</p></header>
    <div><p>{invoice.patientName}</p><p>Invoice #{invoice.id} · Appointment #{invoice.appointmentId}</p></div>
    <table className="w-full"><thead><tr className="border-b text-left"><th>Charge</th><th className="text-right">Amount</th></tr></thead><tbody>{invoice.lines.map(row => <tr key={row.id}><td>{row.description}</td><td className="text-right">{formatPkr(row.amountMinor)}</td></tr>)}</tbody></table>
    <dl className="border-t pt-3"><dt>Invoice total</dt><dd>{formatPkr(invoice.totalMinor)}</dd><dt>Payment received</dt><dd className="font-semibold">{formatPkr(payment.amountMinor)} · {payment.method}{payment.reference && ' · ' + payment.reference}</dd><dt>Balance after this payment</dt><dd>{formatPkr(outstanding)}</dd></dl>
    <PrintButton />
  </main>;
}

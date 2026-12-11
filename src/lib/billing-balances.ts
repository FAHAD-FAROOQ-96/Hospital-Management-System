export type LedgerInvoice = {
  totalMinor: number;
  lines: { credits: { amountMinor: number }[] }[];
  payments: { amountMinor: number; refunds: { amountMinor: number }[] }[];
  payerClaim?: { status: string; approvedMinor: number; payments: { amountMinor: number }[] } | null;
};

export function paymentRemaining(payment: LedgerInvoice['payments'][number]) {
  return payment.amountMinor - payment.refunds.reduce((total, refund) => total + refund.amountMinor, 0);
}

export function invoiceTotals(invoice: LedgerInvoice) {
  const creditMinor = invoice.lines.reduce((total, line) => total + line.credits.reduce((sum, credit) => sum + credit.amountMinor, 0), 0);
  const postedMinor = invoice.payments.reduce((total, payment) => total + payment.amountMinor, 0);
  const paidMinor = invoice.payments.reduce((total, payment) => total + paymentRemaining(payment), 0);
  const netMinor = invoice.totalMinor - creditMinor;
  const balanceMinor = Math.max(netMinor - paidMinor, 0);
  const claim = invoice.payerClaim;
  const payerOutstandingMinor = claim?.status === 'APPROVED' ? Math.max(0, claim.approvedMinor - claim.payments.reduce((total, payment) => total + payment.amountMinor, 0)) : 0;
  return { creditMinor, postedMinor, refundedMinor: postedMinor - paidMinor, paidMinor, netMinor,
    balanceMinor, payerOutstandingMinor, patientDueMinor: Math.max(balanceMinor - payerOutstandingMinor, 0), refundableMinor: Math.max(paidMinor - netMinor, 0) };
}

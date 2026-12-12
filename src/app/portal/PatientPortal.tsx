'use client';

import { useState } from 'react';
import Link from 'next/link';
import { formatPkr } from '@/lib/money';
import { button, dateTime, input, label, panel, useWorkspace } from '@/app/(dashboard)/operations/ui';

type PortalData = { patient: { id: number; firstName: string | null; lastName: string | null;
  appointments: { id: number; appointmentType: string; appointmentDate: string | null; appointmentTime: string | null; status: string; doctor: { name: string } | null }[];
  prescriptions: { id: number; createdAt: string; advice: string | null; followUp: string | null; medicines: { dosage: string; frequency: string; duration: string; instructions: string | null; medicine: { medicineName: string; strength: string } }[] }[];
} | null; invoices?: { id: number; careStayId: number | null; totals: { netMinor: number; balanceMinor: number; patientDueMinor: number; payerOutstandingMinor: number; refundableMinor: number }; payments: { id: number; amountMinor: number; refunds: { id: number; amountMinor: number }[] }[] }[];
  imaging?: { id: number; study: string; modality: string; findings: string | null; impression: string | null; releasedAt: string | null; releasedByName: string | null }[];
  labs?: { id: number; name: string; version?: number; completedAt: string | null; notes: string | null; rows: { parameterName: string; value: string | null; unit: string | null; referenceRange: string | null }[] }[];
  discharges?: { id: number; endedAt: string | null; summary: string; instructions: string | null }[] };
const sections = ['Appointments', 'Prescriptions', 'Lab results', 'Imaging reports', 'Discharge', 'Billing'] as const;

export default function PatientPortal({ demo }: { demo: boolean }) {
  const { data, error, busy, run } = useWorkspace<PortalData>('/api/portal');
  const [tab, setTab] = useState<typeof sections[number]>('Appointments');
  const patient = data?.patient;
  return <>{!data && !error && <p role="status" className={panel}>Loading your portal…</p>}{error && <p role="alert" className="rounded bg-red-50 p-3 text-red-800">{error}</p>}
    {data && !patient && demo && <section className={panel}><h2 className="font-semibold">Explore sample patient records</h2><p>Sign out and use the provided demo credentials for <strong className="break-all">patient@hms.example.test</strong> to see appointments, results, and billing.</p></section>}
    {data && !patient && <form className={panel} onSubmit={event => { event.preventDefault(); const code = new FormData(event.currentTarget).get('code'); void run({ action: 'claim', code }, 'Portal access activated.'); }}>
      <h2 className="font-semibold">Activate your portal access</h2><p>Ask the hospital for a one-time enrollment code after verifying your identity.</p><p id="enrollment-help">Enter the 32-character code issued for this account.</p>
      <label className="block">Enrollment code<input className={input} name="code" required minLength={32} maxLength={32} aria-describedby="enrollment-help" autoComplete="one-time-code" spellCheck={false} /></label><button className={button} disabled={busy}>Activate access</button>
    </form>}
    {patient && <><p className="font-semibold">{patient.firstName} {patient.lastName} · PAT-{String(patient.id).padStart(5, '0')}</p><nav className="flex flex-wrap gap-3" aria-label="Patient records">{sections.map(name => <button key={name} type="button" aria-pressed={tab === name} onClick={() => setTab(name)} className={`rounded border px-3 py-2 ${tab === name ? 'bg-blue-700 text-white' : ''}`}>{name}</button>)}</nav>
      {tab === 'Appointments' && <section className={panel}>{patient.appointments.map(row => <p key={row.id}>{label(row.appointmentType)} · {row.appointmentDate?.slice(0, 10) ?? 'Date unavailable'} {row.appointmentTime ?? ''} · {row.doctor?.name ?? 'Doctor unassigned'} · {label(row.status)}</p>)}{!patient.appointments.length && <p>No appointments to show.</p>}</section>}
      {tab === 'Prescriptions' && <section className={panel}>{patient.prescriptions.map(row => <details key={row.id}><summary className="cursor-pointer font-medium">Prescription #{row.id} · {dateTime(row.createdAt)}</summary>{row.medicines.map((med, index) => <p key={index}>{med.medicine.medicineName} · {med.medicine.strength} · {med.dosage} · {med.frequency} · {med.duration}{med.instructions && ` · ${med.instructions}`}</p>)}{row.advice && <p>{row.advice}</p>}{row.followUp && <p>{row.followUp}</p>}</details>)}{!patient.prescriptions.length && <p>No prescriptions to show.</p>}</section>}
      {tab === 'Lab results' && <section className={panel}>{data.labs?.map(lab => <details key={lab.id}><summary className="cursor-pointer font-medium">{lab.name}{lab.version && ' · Corrected v' + lab.version}{lab.completedAt && ` · ${dateTime(lab.completedAt)}`}</summary>{lab.rows.map((row, index) => <p key={index}>{row.parameterName} · {row.value ?? '—'} {row.unit ?? ''}{row.referenceRange && ` · Reference ${row.referenceRange}`}</p>)}{lab.notes && <p className="whitespace-pre-wrap">{lab.notes}</p>}</details>)}{!data.labs?.length && <p>No released lab reports to show.</p>}</section>}
      {tab === 'Imaging reports' && <section className={panel}>{data.imaging?.map(row => <details key={row.id}><summary className="cursor-pointer font-medium">{row.study} · {row.modality}{row.releasedAt && ` · ${dateTime(row.releasedAt)}`}</summary><p>Released by {row.releasedByName}</p><h3 className="font-medium">Findings</h3><p className="whitespace-pre-wrap">{row.findings}</p><h3 className="font-medium">Impression</h3><p className="whitespace-pre-wrap">{row.impression}</p></details>)}{!data.imaging?.length && <p>No released imaging reports to show.</p>}</section>}
      {tab === 'Discharge' && <section className={panel}>{data.discharges?.map(row => <details key={row.id}><summary className="cursor-pointer font-medium">Care episode #{row.id}{row.endedAt && ` · ${dateTime(row.endedAt)}`}</summary><p className="whitespace-pre-wrap">{row.summary}</p><p className="whitespace-pre-wrap">{row.instructions}</p></details>)}{!data.discharges?.length && <p>No discharge summaries to show.</p>}</section>}
      {tab === 'Billing' && <section className={panel}>{data.invoices?.map(row => <div key={row.id} className="border-b pb-2"><p>Invoice #{row.id}{row.careStayId && ` · Inpatient episode #${row.careStayId}`} · Adjusted total {formatPkr(row.totals.netMinor)} · Patient due {formatPkr(row.totals.patientDueMinor)}{row.totals.payerOutstandingMinor > 0 && <> · Payer due {formatPkr(row.totals.payerOutstandingMinor)}</>}{row.totals.refundableMinor > 0 && ` · Refundable credit ${formatPkr(row.totals.refundableMinor)}`}</p>{row.payments.map(payment => <span key={payment.id}><Link className="mr-3 text-blue-700 underline" href={`/billing/receipts/${payment.id}`}>Receipt #{payment.id}</Link>{payment.refunds.map(refund => <Link key={refund.id} className="mr-3 text-blue-700 underline" href={`/billing/refunds/${refund.id}`}>Refund receipt #{refund.id}</Link>)}</span>)}</div>)}{!data.invoices?.length && <p>No invoices to show.</p>}</section>}
    </>}
  </>;
}

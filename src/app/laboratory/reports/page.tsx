import Link from 'next/link';
import prisma from '@/lib/dbConnect';
import { requireRole, assertPermission } from '@/lib/server-auth';
import { P } from '@/lib/permissions';
import { formatPkr } from '@/lib/money';

export const dynamic = 'force-dynamic';

// ─── Helpers ────────────────────────────────────────────────────────────────

function formatPKR(v: number | null | undefined): string {
  if (v == null) return 'Rs 0';
  return `Rs ${v.toLocaleString('en-PK', { maximumFractionDigits: 0 })}`;
}

function parseDateParam(s?: string, defaultVal: Date = new Date()): Date {
  if (s) {
    const d = new Date(s + 'T00:00:00');
    if (!isNaN(d.getTime())) return d;
  }
  return defaultVal;
}

function toISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function startOf(d: Date): Date {
  const x = new Date(d); x.setHours(0, 0, 0, 0); return x;
}

function endOf(d: Date): Date {
  const x = new Date(d); x.setHours(23, 59, 59, 999); return x;
}

function fmtDate(d: Date): string {
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function fmtTime(d: Date): string {
  return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

function formatTypeLabel(type: string): string {
  return type.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default async function LaboratoryReportsPage({
  searchParams,
}: {
  searchParams: Promise<{
    rangeType?: string;
    startDate?: string;
    endDate?: string;
    tab?: string;
  }>;
}) {
  const { user } = await requireRole('ADMIN', 'SUPER_ADMIN', 'LAB_TECHNICIAN');
  await assertPermission(P.reports.read);

  const params = await searchParams;
  const rangeType = params.rangeType || 'today';
  const activeTab = params.tab || 'overview';

  const today = new Date();
  let startDate: Date;
  let endDate: Date;

  if (rangeType === 'today') {
    startDate = startOf(today); endDate = endOf(today);
  } else if (rangeType === 'yesterday') {
    const y = new Date(today); y.setDate(today.getDate() - 1);
    startDate = startOf(y); endDate = endOf(y);
  } else if (rangeType === 'week') {
    const sun = new Date(today); sun.setDate(today.getDate() - today.getDay());
    startDate = startOf(sun); endDate = endOf(today);
  } else if (rangeType === 'month') {
    startDate = new Date(today.getFullYear(), today.getMonth(), 1, 0, 0, 0, 0);
    endDate = endOf(today);
  } else if (rangeType === 'year') {
    startDate = new Date(today.getFullYear(), 0, 1, 0, 0, 0, 0);
    endDate = endOf(today);
  } else if (rangeType === 'all') {
    startDate = new Date(2025, 0, 1);
    endDate = endOf(today);
  } else if (rangeType === 'custom') {
    startDate = startOf(parseDateParam(params.startDate, today));
    endDate = endOf(parseDateParam(params.endDate, today));
  } else {
    startDate = startOf(today); endDate = endOf(today);
  }

  // ─── Fee Settings ──────────────────────────────────────────────────────────
  const feeSettings = await prisma.appointmentFeeSetting.findMany();
  const feeSettingsMap = new Map(feeSettings.map(s => [s.appointmentType, s.fee]));
  const DEFAULT_FEES: Record<string, number> = {
    CHECKUP: 500, CONSULTATION: 1000, FOLLOW_UP: 300,
    SESSION: 1500, OPERATION: 10000, EMERGENCY: 2000,
  };
  const getFallbackFee = (type: string): number => {
    const key = type.toUpperCase().replace(/ /g, '_');
    return feeSettingsMap.get(key) ?? DEFAULT_FEES[key] ?? 500;
  };

  // ─── Fetch Lab Test Requests ───────────────────────────────────────────────
  const labRequests = await prisma.labTestRequest.findMany({
    where: { createdAt: { gte: startDate, lte: endDate } },
    include: {
      patient: true,
      prescription: { include: { appointment: true } },
      // Also fetch basePrice so we can fall back when basePriceAtRequest is null
      laboratoryTest: { select: { name: true, basePrice: true } },
      results: {
        include: {
          enteredBy: {
            select: {
              id: true, name: true,
              employee: { select: { firstName: true, lastName: true, empId: true } },
            },
          },
        },
        take: 1,
      },
    },
    orderBy: { createdAt: 'asc' },
  });

  // ─── Fetch Appointments ────────────────────────────────────────────────────
  const appointments = await prisma.appointment.findMany({
    where: { createdAt: { gte: startDate, lte: endDate } },
    include: {
      patient: true,
      doctor: true,
      createdBy: {
        select: {
          id: true,
          name: true,
          employee: { select: { firstName: true, lastName: true } },
        },
      },
    },
    orderBy: { createdAt: 'asc' },
  });

  // ─── Process Lab Rows ──────────────────────────────────────────────────────
  type LabRow = (typeof labRequests)[number] & {
    _techId: string; _techName: string;
    _patientName: string; _completionStatus: 'COMPLETED' | 'PENDING';
    _effectiveBasePrice: number;  // resolved: basePriceAtRequest → lab test basePrice → 0
    _effectiveFinalPrice: number; // resolved: finalPrice → _effectiveBasePrice (minus any discount)
    _priceSource: 'snapshot' | 'lab-master' | 'none'; // where the price came from
  };

  const labRows: LabRow[] = labRequests.map(r => {
    const enteredBy = r.results?.[0]?.enteredBy;
    const techId = enteredBy?.id ?? 'UNKNOWN';
    const techName = enteredBy
      ? (enteredBy.employee
          ? `${enteredBy.employee.firstName} ${enteredBy.employee.lastName}`.trim()
          : enteredBy.name)
      : 'Unknown Technician';
    const appt = r.prescription?.appointment;
    const patientName = appt
      ? [appt.firstName, appt.lastName].filter(Boolean).join(' ') || `Patient #${r.patientId}`
      : `Patient #${r.patientId}`;
    const completionStatus: 'COMPLETED' | 'PENDING' = r.status === 'COMPLETED' ? 'COMPLETED' : 'PENDING';

    // Resolve the effective base price with fallback chain
    let _effectiveBasePrice: number;
    let _priceSource: 'snapshot' | 'lab-master' | 'none';
    if (r.basePriceAtRequest != null) {
      _effectiveBasePrice = r.basePriceAtRequest;
      _priceSource = 'snapshot';
    } else if (r.laboratoryTest?.basePrice != null) {
      _effectiveBasePrice = r.laboratoryTest.basePrice;
      _priceSource = 'lab-master';
    } else {
      _effectiveBasePrice = 0;
      _priceSource = 'none';
    }

    // Resolve the effective final price
    let _effectiveFinalPrice: number;
    if (r.finalPrice != null) {
      _effectiveFinalPrice = r.finalPrice;
    } else if (r.discountAmount != null && r.discountAmount > 0) {
      _effectiveFinalPrice = _effectiveBasePrice - r.discountAmount;
    } else if (r.discountPercent != null && r.discountPercent > 0) {
      _effectiveFinalPrice = _effectiveBasePrice - (_effectiveBasePrice * r.discountPercent) / 100;
    } else {
      _effectiveFinalPrice = _effectiveBasePrice;
    }

    return { ...r, _techId: techId, _techName: techName, _patientName: patientName, _completionStatus: completionStatus, _effectiveBasePrice, _effectiveFinalPrice, _priceSource };
  });

  // ─── Lab Aggregations — use _effectiveBasePrice / _effectiveFinalPrice ────
  const totalLabCount = labRows.length;
  const completedLabCount = labRows.filter(r => r._completionStatus === 'COMPLETED').length;
  // Gross = sum of effective base prices (falls back to admin-set lab master price)
  const totalLabGross = labRows.reduce((s, r) => s + r._effectiveBasePrice, 0);
  const totalLabDiscount = labRows.reduce((s, r) => s + (r.discountAmount ?? 0), 0);
  // Estimated charges for completed tests. Payment records are in Billing.
  const totalLabReceived = labRows
    .filter(r => r._completionStatus === 'COMPLETED')
    .reduce((s, r) => s + r._effectiveFinalPrice, 0);

  // Per-technician summary
  const techMap = new Map<string, { name: string; rows: LabRow[]; gross: number; discount: number; received: number; completed: number }>();
  for (const r of labRows) {
    const e = techMap.get(r._techId) ?? { name: r._techName, rows: [], gross: 0, discount: 0, received: 0, completed: 0 };
    e.rows.push(r);
    e.gross += r._effectiveBasePrice;
    e.discount += r.discountAmount ?? 0;
    if (r._completionStatus === 'COMPLETED') { e.received += r._effectiveFinalPrice; e.completed += 1; }
    techMap.set(r._techId, e);
  }

  // Per-test summary
  const testMap = new Map<string, { tests: number; gross: number; discount: number; final: number }>();
  for (const r of labRows) {
    const name = r.laboratoryTest?.name ?? r.testName;
    const e = testMap.get(name) ?? { tests: 0, gross: 0, discount: 0, final: 0 };
    e.tests++;
    e.gross += r._effectiveBasePrice;
    e.discount += r.discountAmount ?? 0;
    e.final += r._effectiveFinalPrice;
    testMap.set(name, e);
  }
  const testSummary = Array.from(testMap.entries()).map(([name, v]) => ({ name, ...v })).sort((a, b) => b.final - a.final);

  // ─── Appointment Aggregations ──────────────────────────────────────────────
  const totalApptCount = appointments.length;
  const completedApptCount = appointments.filter(a => a.status === 'COMPLETED').length;
  const cancelledApptCount = appointments.filter(a => a.status === 'CANCELLED').length;
  const totalApptCharges = appointments.filter(a => a.status === 'COMPLETED').reduce((sum, a) => {
    return sum + (a.fee ?? getFallbackFee(a.appointmentType));
  }, 0);

  // Per-doctor summary
  const doctorMap = new Map<string, {
    name: string; appointments: (typeof appointments)[number][]; total: number; completed: number; revenue: number;
  }>();
  for (const a of appointments) {
    const key = a.doctorId ? String(a.doctorId) : 'UNASSIGNED';
    const dName = a.doctor?.name ?? 'Unassigned';
    const e = doctorMap.get(key) ?? { name: dName, appointments: [], total: 0, completed: 0, revenue: 0 };
    e.appointments.push(a);
    e.total++;
    if (a.status === 'COMPLETED') {
      e.completed++;
      e.revenue += a.fee ?? getFallbackFee(a.appointmentType);
    }
    doctorMap.set(key, e);
  }

  // Per-type summary
  const apptTypeMap = new Map<string, { booked: number; completed: number; revenue: number }>();
  for (const a of appointments) {
    const e = apptTypeMap.get(a.appointmentType) ?? { booked: 0, completed: 0, revenue: 0 };
    e.booked++;
    if (a.status === 'COMPLETED') { e.completed++; e.revenue += a.fee ?? getFallbackFee(a.appointmentType); }
    apptTypeMap.set(a.appointmentType, e);
  }
  const apptTypeSummary = Array.from(apptTypeMap.entries()).map(([type, v]) => ({ type, ...v })).sort((a, b) => b.revenue - a.revenue);

  // ─── Combined Totals ───────────────────────────────────────────────────────
  const posted = user.role === 'LAB_TECHNICIAN' ? null : await prisma.$transaction(async tx => {
    const from = new Date(toISODate(startDate) + 'T00:00:00+05:00');
    const last = new Date(toISODate(endDate) + 'T00:00:00+05:00');
    const createdAt = { gte: from, lt: new Date(last.getTime() + 86_400_000) };
    const [payment, refund] = await Promise.all([
      tx.invoicePayment.aggregate({ where: { createdAt }, _sum: { amountMinor: true } }),
      tx.invoiceRefund.aggregate({ where: { createdAt }, _sum: { amountMinor: true } }),
    ]);
    return (payment._sum.amountMinor ?? 0) - (refund._sum.amountMinor ?? 0);
  });
  const formattedDateRange = `${fmtDate(startDate)} – ${fmtDate(endDate)}`;

  const tabHref = (t: string) => `/laboratory/reports?rangeType=${rangeType}&tab=${t}${rangeType === 'custom' ? `&startDate=${toISODate(startDate)}&endDate=${toISODate(endDate)}` : ''}`;

  // ─── Render ───────────────────────────────────────────────────────────────
  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(135deg,#0f172a 0%,#1e293b 100%)', fontFamily: "'Inter',system-ui,sans-serif" }}>
      
      {/* ── Top Bar ── */}
      <div style={{ background: 'rgba(15,23,42,0.95)', borderBottom: '1px solid rgba(255,255,255,0.08)', padding: '14px 28px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, position: 'sticky', top: 0, zIndex: 100 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 36, height: 36, borderRadius: 10, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>📊</div>
          <div>
            <h1 style={{ fontSize: 18, fontWeight: 800, color: '#f8fafc', letterSpacing: '-0.02em' }}>Laboratory financial reports</h1>
            <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 1 }}>{formattedDateRange}</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {user.role !== 'LAB_TECHNICIAN' && <Link href={user.role === 'SUPER_ADMIN' ? '/super-admin/dashboard' : '/admin/dashboard'} style={{ background: 'rgba(255,255,255,0.06)', color: '#cbd5e1', borderRadius: 8, padding: '6px 14px', fontSize: 12, textDecoration: 'none', border: '1px solid rgba(255,255,255,0.1)', fontWeight: 600 }}>← Dashboard</Link>}
          <Link href="/laboratory/tests" style={{ background: 'rgba(255,255,255,0.06)', color: '#cbd5e1', borderRadius: 8, padding: '6px 14px', fontSize: 12, textDecoration: 'none', border: '1px solid rgba(255,255,255,0.1)', fontWeight: 600 }}>← Lab Tests</Link>
        </div>
      </div>

      <div style={{ maxWidth: 1400, margin: '0 auto', padding: '28px 20px' }}>

        {/* ── Date Filter ── */}
        <div style={{ background: 'rgba(255,255,255,0.04)', borderRadius: 16, border: '1px solid rgba(255,255,255,0.08)', padding: '18px 22px', marginBottom: 24 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 14 }}>
            <span style={{ fontSize: 10, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.1em', marginRight: 8 }}>Period:</span>
            {(['today','yesterday','week','month','year','all'] as const).map(range => {
              const labels: Record<string,string> = { today:'Today', yesterday:'Yesterday', week:'This Week', month:'This Month', year:'This Year', all:'All Time' };
              const active = rangeType === range;
              return (
                <Link key={range} href={`/laboratory/reports?rangeType=${range}&tab=${activeTab}`} style={{
                  display: 'inline-block', padding: '6px 14px', borderRadius: 8, fontSize: 12, fontWeight: 600,
                  textDecoration: 'none', border: '1px solid',
                  borderColor: active ? '#6366f1' : 'rgba(255,255,255,0.1)',
                  background: active ? 'rgba(99,102,241,0.2)' : 'rgba(255,255,255,0.04)',
                  color: active ? '#a5b4fc' : '#94a3b8',
                }}>
                  {labels[range]}
                </Link>
              );
            })}
          </div>
          <form method="get" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            <input type="hidden" name="rangeType" value="custom" />
            <input type="hidden" name="tab" value={activeTab} />
            <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Custom:</span>
            {[['startDate', toISODate(startDate)], ['endDate', toISODate(endDate)]].map(([n, def]) => (
              <input key={n} type="date" name={n} defaultValue={def} style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, padding: '6px 10px', fontSize: 12, color: '#e2e8f0', colorScheme: 'dark' }} />
            ))}
            <button type="submit" style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 'none', borderRadius: 8, padding: '7px 18px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>Apply</button>
          </form>
        </div>

        {/* ── Summary KPI Cards ── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px,1fr))', gap: 14, marginBottom: 28 }}>
          {[
            ...(posted === null ? [] : [{ label: 'Net posted collections', value: formatPkr(posted), sub: 'Facility payments less refunds · Pakistan time', gradient: 'linear-gradient(135deg,#6366f1,#8b5cf6)', icon: '💰' }]),
            { label: 'Appointment Charges', value: formatPKR(totalApptCharges), sub: `${completedApptCount}/${totalApptCount} completed`, gradient: 'linear-gradient(135deg,#0ea5e9,#38bdf8)', icon: '🤝' },
            { label: 'Lab Tests Charges', value: formatPKR(totalLabReceived), sub: `${completedLabCount}/${totalLabCount} completed`, gradient: 'linear-gradient(135deg,#10b981,#34d399)', icon: '🧪' },
            { label: 'Lab Gross Charges', value: formatPKR(totalLabGross), sub: `Discount: ${formatPKR(totalLabDiscount)}`, gradient: 'linear-gradient(135deg,#f59e0b,#fbbf24)', icon: '🔬' },
            { label: 'Cancelled Appointments', value: String(cancelledApptCount), sub: `of ${totalApptCount} total`, gradient: 'linear-gradient(135deg,#ef4444,#f87171)', icon: '❌' },
          ].map(({ label, value, sub, gradient, icon }) => (
            <div key={label} style={{ background: 'rgba(255,255,255,0.04)', borderRadius: 16, border: '1px solid rgba(255,255,255,0.08)', padding: '20px', overflow: 'hidden', position: 'relative' }}>
              <div style={{ position: 'absolute', top: -20, right: -20, width: 80, height: 80, borderRadius: '50%', background: gradient, opacity: 0.15 }} />
              <div style={{ fontSize: 22, marginBottom: 8 }}>{icon}</div>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 4 }}>{label}</div>
              <div style={{ fontSize: 22, fontWeight: 800, background: gradient, WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', marginBottom: 4 }}>{value}</div>
              <div style={{ fontSize: 11, color: '#475569' }}>{sub}</div>
            </div>
          ))}
        </div>

        {/* ── Tab Navigation ── */}
        <div style={{ display: 'flex', gap: 4, background: 'rgba(255,255,255,0.04)', borderRadius: 12, padding: 4, marginBottom: 24, border: '1px solid rgba(255,255,255,0.06)', width: 'fit-content', flexWrap: 'wrap' }}>
          {[
            { id: 'overview', label: '📋 Overview' },
            { id: 'appointments', label: '🤝 Appointments' },
            { id: 'lab', label: '🧪 Lab Tests' },
            { id: 'per-person', label: '👤 Per Person' },
          ].map(({ id, label }) => {
            const isActive = activeTab === id;
            return (
              <Link key={id} href={tabHref(id)} style={{
                display: 'inline-block', padding: '8px 20px', borderRadius: 8, fontSize: 13, fontWeight: 600,
                textDecoration: 'none',
                background: isActive ? 'rgba(99,102,241,0.25)' : 'transparent',
                color: isActive ? '#a5b4fc' : '#64748b',
                border: isActive ? '1px solid rgba(99,102,241,0.4)' : '1px solid transparent',
              }}>
                {label}
              </Link>
            );
          })}
        </div>

        {/* ══════════════════════ TAB: OVERVIEW ══════════════════════ */}
        {activeTab === 'overview' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            
            <GlassCard title="Appointment Types Breakdown" icon="🤝">
              {appointments.length === 0 ? (
                <EmptyState msg="No appointments in this period" />
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={tableStyle}>
                    <thead>
                      <tr style={theadRowStyle}>
                        {['Appointment Type', 'Total Booked', 'Completed', 'Charges'].map(h => <Th key={h}>{h}</Th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {apptTypeSummary.map((item, i) => (
                        <tr key={item.type} style={i % 2 === 0 ? evenRowStyle : oddRowStyle}>
                          <Td><TypeBadge label={formatTypeLabel(item.type)} /></Td>
                          <Td center>{item.booked}</Td>
                          <Td center><span style={{ color: '#34d399', fontWeight: 700 }}>{item.completed}</span></Td>
                          <Td right><span style={{ color: '#34d399', fontWeight: 700 }}>{formatPKR(item.revenue)}</span></Td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr style={{ background: 'rgba(99,102,241,0.1)', borderTop: '1px solid rgba(99,102,241,0.3)' }}>
                        <td style={{ ...tdStyle, fontWeight: 700, color: '#a5b4fc' }}>Total</td>
                        <td style={{ ...tdStyle, textAlign: 'center', fontWeight: 700, color: '#e2e8f0' }}>{totalApptCount}</td>
                        <td style={{ ...tdStyle, textAlign: 'center', fontWeight: 700, color: '#34d399' }}>{completedApptCount}</td>
                        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: '#34d399' }}>{formatPKR(totalApptCharges)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </GlassCard>

            <GlassCard title="Lab Test Types Breakdown" icon="🧪">
              {labRows.length === 0 ? (
                <EmptyState msg="No lab tests in this period" />
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={tableStyle}>
                    <thead>
                      <tr style={theadRowStyle}>
                        {['Test Name', 'Count', 'Gross Charges', 'Discount', 'Final Amount'].map(h => <Th key={h}>{h}</Th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {testSummary.map((t, i) => (
                        <tr key={t.name} style={i % 2 === 0 ? evenRowStyle : oddRowStyle}>
                          <Td><span style={{ fontWeight: 600, color: '#e2e8f0' }}>{t.name}</span></Td>
                          <Td center>{t.tests}</Td>
                          <Td center>{formatPKR(t.gross)}</Td>
                          <Td center><span style={{ color: '#f87171' }}>{t.discount > 0 ? `-${formatPKR(t.discount)}` : '—'}</span></Td>
                          <Td right><span style={{ color: '#34d399', fontWeight: 700 }}>{formatPKR(t.final)}</span></Td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr style={{ background: 'rgba(16,185,129,0.1)', borderTop: '1px solid rgba(16,185,129,0.3)' }}>
                        <td style={{ ...tdStyle, fontWeight: 700, color: '#34d399' }}>Total ({totalLabCount} tests)</td>
                        <td style={{ ...tdStyle, textAlign: 'center' }}></td>
                        <td style={{ ...tdStyle, textAlign: 'center', fontWeight: 700, color: '#e2e8f0' }}>{formatPKR(totalLabGross)}</td>
                        <td style={{ ...tdStyle, textAlign: 'center', fontWeight: 700, color: '#f87171' }}>{totalLabDiscount > 0 ? `-${formatPKR(totalLabDiscount)}` : '—'}</td>
                        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: '#34d399' }}>{formatPKR(totalLabReceived)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </GlassCard>
          </div>
        )}

        {/* ══════════════════════ TAB: APPOINTMENTS ══════════════════════ */}
        {activeTab === 'appointments' && (
          <GlassCard title={`Appointment Transactions — ${formattedDateRange}`} icon="🤝" count={appointments.length}>
            {appointments.length === 0 ? (
              <EmptyState msg="No appointments found in this period." />
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ ...tableStyle, minWidth: 1000 }}>
                  <thead>
                    <tr style={theadRowStyle}>
                      {['#', 'Date / Time', 'Patient Name', 'Phone', 'Doctor', 'Type', 'Method', 'Fee', 'Status', 'Booked By'].map(h => <Th key={h}>{h}</Th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {appointments.map((appt, idx) => {
                      const isCompleted = appt.status === 'COMPLETED';
                      const displayName = [appt.firstName, appt.lastName].filter(Boolean).join(' ') || `Patient #${appt.patientId}`;
                      const feeFromRecord = appt.fee != null;                           // stored on the appointment itself
                      const recordedFee = appt.fee ?? getFallbackFee(appt.appointmentType); // falls back to admin-configured setting
                      return (
                        <tr key={appt.id} style={idx % 2 === 0 ? evenRowStyle : oddRowStyle}>
                          <td style={{ ...tdStyle, color: '#475569', fontSize: 11 }}>{idx + 1}</td>
                          <td style={tdStyle}>
                            <div style={{ color: '#cbd5e1', fontWeight: 500, fontSize: 12 }}>{fmtDate(appt.createdAt)}</div>
                            <div style={{ color: '#475569', fontSize: 11 }}>{fmtTime(appt.createdAt)}</div>
                          </td>
                          <td style={{ ...tdStyle, fontWeight: 600, color: '#e2e8f0' }}>{displayName}</td>
                          <td style={{ ...tdStyle, color: '#94a3b8', fontSize: 12 }}>{appt.phone}</td>
                          <td style={{ ...tdStyle, color: '#cbd5e1' }}>{appt.doctor?.name ?? <span style={{ color: '#475569', fontStyle: 'italic' }}>Unassigned</span>}</td>
                          <td style={tdStyle}><TypeBadge label={formatTypeLabel(appt.appointmentType)} /></td>
                          <td style={{ ...tdStyle, color: '#94a3b8', fontSize: 12 }}>{appt.paymentMethod}</td>
                          <td style={tdStyle}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                              <span style={{ fontWeight: 700, color: isCompleted ? '#34d399' : '#e2e8f0' }}>
                                {formatPKR(recordedFee)}
                              </span>
                              {!feeFromRecord && (
                                <span style={{ fontSize: 9, background: 'rgba(251,191,36,0.15)', color: '#fbbf24', borderRadius: 4, padding: '1px 5px', fontWeight: 700, letterSpacing: '0.03em' }}>
                                  ADMIN PRICE
                                </span>
                              )}
                            </div>
                          </td>
                          <td style={tdStyle}><StatusBadge status={appt.status} /></td>
                          <td style={{ ...tdStyle, color: '#a5b4fc', fontWeight: 600, fontSize: 12 }}>
                            {appt.createdBy
                              ? (appt.createdBy.employee
                                  ? `${appt.createdBy.employee.firstName} ${appt.createdBy.employee.lastName}`.trim()
                                  : appt.createdBy.name)
                              : <span style={{ color: '#475569', fontStyle: 'italic' }}>—</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </GlassCard>
        )}

        {/* ══════════════════════ TAB: LAB TESTS ══════════════════════ */}
        {activeTab === 'lab' && (
          <GlassCard title={`Lab Test Activity — ${formattedDateRange}`} icon="🧪" count={labRows.length}>
            {labRows.length === 0 ? (
              <EmptyState msg="No lab test requests found in this period." />
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ ...tableStyle, minWidth: 1100 }}>
                  <thead>
                    <tr style={theadRowStyle}>
                      {['#', 'Date / Time', 'Technician', 'Patient', 'Test', 'Base Price', 'Disc %', 'Discount', 'Final Price', 'Status'].map(h => <Th key={h}>{h}</Th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {labRows.map((r, idx) => {
                      const completed = r._completionStatus === 'COMPLETED';
                      return (
                        <tr key={r.id} style={idx % 2 === 0 ? evenRowStyle : oddRowStyle}>
                          <td style={{ ...tdStyle, color: '#475569', fontSize: 11 }}>{idx + 1}</td>
                          <td style={tdStyle}>
                            <div style={{ color: '#cbd5e1', fontWeight: 500, fontSize: 12 }}>{fmtDate(r.createdAt)}</div>
                            <div style={{ color: '#475569', fontSize: 11 }}>{fmtTime(r.createdAt)}</div>
                          </td>
                          <td style={{ ...tdStyle, fontWeight: 600, color: '#a5b4fc' }}>{r._techName}</td>
                          <td style={{ ...tdStyle, color: '#e2e8f0', fontWeight: 500 }}>{r._patientName}</td>
                          <td style={{ ...tdStyle, color: '#cbd5e1', fontWeight: 500 }}>{r.laboratoryTest?.name ?? r.testName}</td>
                          <td style={tdStyle}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                              <span style={{ color: r._priceSource === 'none' ? '#475569' : '#94a3b8', fontWeight: r._priceSource !== 'none' ? 500 : 400 }}>
                                {r._priceSource === 'none' ? '—' : formatPKR(r._effectiveBasePrice)}
                              </span>
                              {r._priceSource === 'lab-master' && (
                                <span style={{ fontSize: 9, background: 'rgba(251,191,36,0.15)', color: '#fbbf24', borderRadius: 4, padding: '1px 5px', fontWeight: 700, letterSpacing: '0.03em' }}>
                                  ADMIN PRICE
                                </span>
                              )}
                            </div>
                          </td>
                          <td style={{ ...tdStyle, color: '#94a3b8' }}>{r.discountPercent != null ? `${r.discountPercent}%` : '—'}</td>
                          <td style={{ ...tdStyle, color: '#f87171' }}>
                            {(r.discountAmount ?? 0) > 0 ? `-${formatPKR(r.discountAmount)}` : '—'}
                          </td>
                          <td style={{ ...tdStyle, fontWeight: 700, color: r._priceSource === 'none' ? '#475569' : '#34d399' }}>
                            {r._priceSource === 'none' ? '—' : formatPKR(r._effectiveFinalPrice)}
                          </td>
                          <td style={tdStyle}><StatusBadge status={completed ? 'COMPLETED' : r.status.replace(/_/g, ' ')} /></td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr style={{ background: 'rgba(16,185,129,0.08)', borderTop: '1px solid rgba(16,185,129,0.25)' }}>
                      <td colSpan={5} style={{ ...tdStyle, fontWeight: 700, color: '#34d399' }}>Totals ({totalLabCount} tests)</td>
                      <td style={{ ...tdStyle, fontWeight: 700, color: '#94a3b8' }}>{formatPKR(totalLabGross)}</td>
                      <td></td>
                      <td style={{ ...tdStyle, fontWeight: 700, color: '#f87171' }}>{totalLabDiscount > 0 ? `-${formatPKR(totalLabDiscount)}` : '—'}</td>
                      <td style={{ ...tdStyle, fontWeight: 700, color: '#34d399' }}>{formatPKR(totalLabReceived)}</td>
                      <td></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </GlassCard>
        )}

        {/* ══════════════════════ TAB: PER PERSON ══════════════════════ */}
        {activeTab === 'per-person' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>

            {/* Doctor-wise */}
            <div>
              <h2 style={{ fontSize: 15, fontWeight: 800, color: '#f1f5f9', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ background: 'linear-gradient(135deg,#0ea5e9,#38bdf8)', borderRadius: 8, padding: '4px 10px', fontSize: 11, color: '#fff' }}>🤝 Doctor-wise</span>
                Appointment Charges
              </h2>

              {doctorMap.size === 0 ? (
                <GlassCard title="Doctor Charges" icon="🤝"><EmptyState msg="No appointment data available." /></GlassCard>
              ) : (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(240px,1fr))', gap: 14, marginBottom: 20 }}>
                    {Array.from(doctorMap.values()).sort((a, b) => b.revenue - a.revenue).map((doc) => {
                      const pct = doc.total > 0 ? Math.round((doc.completed / doc.total) * 100) : 0;
                      const cancelled = doc.appointments.filter(a => a.status === 'CANCELLED').length;
                      return (
                        <div key={doc.name} style={{ background: 'rgba(14,165,233,0.07)', borderRadius: 14, border: '1px solid rgba(14,165,233,0.2)', padding: '18px 20px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
                            <div style={{ width: 36, height: 36, borderRadius: 10, background: 'linear-gradient(135deg,#0ea5e9,#38bdf8)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, flexShrink: 0 }}>👨‍⚕️</div>
                            <div style={{ fontWeight: 700, color: '#f1f5f9', fontSize: 14 }}>{doc.name}</div>
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 16px' }}>
                            <StatItem label="Total" value={String(doc.total)} />
                            <StatItem label="Completed" value={String(doc.completed)} color="#34d399" />
                            <StatItem label="Cancelled" value={String(cancelled)} color="#f87171" />
                            <StatItem label="Rate" value={`${pct}%`} color="#38bdf8" />
                            <StatItem label="Charges" value={formatPKR(doc.revenue)} color="#34d399" bold />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <GlassCard title="Doctor Charges Summary Table" icon="📊">
                    <div style={{ overflowX: 'auto' }}>
                      <table style={tableStyle}>
                        <thead>
                          <tr style={theadRowStyle}>
                            {['#', 'Doctor / Person', 'Total Appts', 'Completed', 'Cancelled', 'Estimated Charges'].map(h => <Th key={h}>{h}</Th>)}
                          </tr>
                        </thead>
                        <tbody>
                          {Array.from(doctorMap.values()).sort((a, b) => b.revenue - a.revenue).map((doc, i) => {
                            const cancelled = doc.appointments.filter(a => a.status === 'CANCELLED').length;
                            return (
                              <tr key={doc.name} style={i % 2 === 0 ? evenRowStyle : oddRowStyle}>
                                <td style={{ ...tdStyle, color: '#475569', fontSize: 11 }}>{i + 1}</td>
                                <td style={{ ...tdStyle, fontWeight: 700, color: '#7dd3fc' }}>👨‍⚕️ {doc.name}</td>
                                <Td center>{doc.total}</Td>
                                <Td center><span style={{ color: '#34d399', fontWeight: 700 }}>{doc.completed}</span></Td>
                                <Td center><span style={{ color: '#f87171' }}>{cancelled}</span></Td>
                                <Td right><span style={{ color: '#34d399', fontWeight: 800, fontSize: 14 }}>{formatPKR(doc.revenue)}</span></Td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot>
                          <tr style={{ background: 'rgba(14,165,233,0.12)', borderTop: '1px solid rgba(14,165,233,0.35)' }}>
                            <td style={tdStyle}></td>
                            <td style={{ ...tdStyle, fontWeight: 700, color: '#38bdf8' }}>All Doctors</td>
                            <td style={{ ...tdStyle, textAlign: 'center', fontWeight: 700, color: '#e2e8f0' }}>{totalApptCount}</td>
                            <td style={{ ...tdStyle, textAlign: 'center', fontWeight: 700, color: '#34d399' }}>{completedApptCount}</td>
                            <td style={{ ...tdStyle, textAlign: 'center', fontWeight: 700, color: '#f87171' }}>{cancelledApptCount}</td>
                            <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: '#34d399', fontSize: 15 }}>{formatPKR(totalApptCharges)}</td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </GlassCard>
                </>
              )}
            </div>

            {/* Technician-wise */}
            <div>
              <h2 style={{ fontSize: 15, fontWeight: 800, color: '#f1f5f9', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ background: 'linear-gradient(135deg,#10b981,#34d399)', borderRadius: 8, padding: '4px 10px', fontSize: 11, color: '#fff' }}>🧪 Technician-wise</span>
                Lab Test Charges
              </h2>

              {techMap.size === 0 ? (
                <GlassCard title="Technician Charges" icon="🧪"><EmptyState msg="No lab test data available." /></GlassCard>
              ) : (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(240px,1fr))', gap: 14, marginBottom: 20 }}>
                    {Array.from(techMap.values()).sort((a, b) => b.received - a.received).map(tech => (
                      <div key={tech.name} style={{ background: 'rgba(16,185,129,0.07)', borderRadius: 14, border: '1px solid rgba(16,185,129,0.2)', padding: '18px 20px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
                          <div style={{ width: 36, height: 36, borderRadius: 10, background: 'linear-gradient(135deg,#10b981,#34d399)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, flexShrink: 0 }}>👨‍🔬</div>
                          <div style={{ fontWeight: 700, color: '#f1f5f9', fontSize: 14 }}>{tech.name}</div>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 16px' }}>
                          <StatItem label="Total Tests" value={String(tech.rows.length)} />
                          <StatItem label="Completed" value={String(tech.completed)} color="#34d399" />
                          <StatItem label="Gross" value={formatPKR(tech.gross)} />
                          <StatItem label="Discount" value={tech.discount > 0 ? `-${formatPKR(tech.discount)}` : '—'} color="#f87171" />
                          <StatItem label="Estimated Charges" value={formatPKR(tech.received)} color="#34d399" bold />
                        </div>
                      </div>
                    ))}
                  </div>

                  <GlassCard title="Technician Charges Summary Table" icon="📊">
                    <div style={{ overflowX: 'auto' }}>
                      <table style={tableStyle}>
                        <thead>
                          <tr style={theadRowStyle}>
                            {['#', 'Lab Technician', 'Total Tests', 'Completed', 'Gross Charges', 'Total Discount', 'Estimated Charges'].map(h => <Th key={h}>{h}</Th>)}
                          </tr>
                        </thead>
                        <tbody>
                          {Array.from(techMap.values()).sort((a, b) => b.received - a.received).map((tech, i) => (
                            <tr key={tech.name} style={i % 2 === 0 ? evenRowStyle : oddRowStyle}>
                              <td style={{ ...tdStyle, color: '#475569', fontSize: 11 }}>{i + 1}</td>
                              <td style={{ ...tdStyle, fontWeight: 700, color: '#6ee7b7' }}>👨‍🔬 {tech.name}</td>
                              <Td center>{tech.rows.length}</Td>
                              <Td center><span style={{ color: '#34d399', fontWeight: 700 }}>{tech.completed}</span></Td>
                              <Td center>{formatPKR(tech.gross)}</Td>
                              <Td center><span style={{ color: '#f87171' }}>{tech.discount > 0 ? `-${formatPKR(tech.discount)}` : '—'}</span></Td>
                              <Td right><span style={{ color: '#34d399', fontWeight: 800, fontSize: 14 }}>{formatPKR(tech.received)}</span></Td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr style={{ background: 'rgba(16,185,129,0.12)', borderTop: '1px solid rgba(16,185,129,0.35)' }}>
                            <td style={tdStyle}></td>
                            <td style={{ ...tdStyle, fontWeight: 700, color: '#34d399' }}>All Technicians</td>
                            <td style={{ ...tdStyle, textAlign: 'center', fontWeight: 700, color: '#e2e8f0' }}>{totalLabCount}</td>
                            <td style={{ ...tdStyle, textAlign: 'center', fontWeight: 700, color: '#34d399' }}>{completedLabCount}</td>
                            <td style={{ ...tdStyle, textAlign: 'center', fontWeight: 700, color: '#e2e8f0' }}>{formatPKR(totalLabGross)}</td>
                            <td style={{ ...tdStyle, textAlign: 'center', fontWeight: 700, color: '#f87171' }}>{totalLabDiscount > 0 ? `-${formatPKR(totalLabDiscount)}` : '—'}</td>
                            <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: '#34d399', fontSize: 15 }}>{formatPKR(totalLabReceived)}</td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </GlassCard>
                </>
              )}
            </div>
          </div>
        )}

        {/* Footer */}
        <div style={{ marginTop: 40, paddingTop: 20, borderTop: '1px solid rgba(255,255,255,0.06)', textAlign: 'center', color: '#334155', fontSize: 11 }}>
          HMS Financial Reports · Generated {fmtDate(new Date())} at {fmtTime(new Date())}
        </div>

      </div>
    </div>
  );
}

// ─── Shared Styles ─────────────────────────────────────────────────────────────

const tableStyle: React.CSSProperties = { width: '100%', borderCollapse: 'collapse', fontSize: 13 };
const theadRowStyle: React.CSSProperties = { background: 'rgba(255,255,255,0.03)', borderBottom: '1px solid rgba(255,255,255,0.08)' };
const evenRowStyle: React.CSSProperties = { background: 'transparent', borderBottom: '1px solid rgba(255,255,255,0.04)' };
const oddRowStyle: React.CSSProperties = { background: 'rgba(255,255,255,0.02)', borderBottom: '1px solid rgba(255,255,255,0.04)' };
const tdStyle: React.CSSProperties = { padding: '11px 16px', verticalAlign: 'middle', whiteSpace: 'nowrap', color: '#94a3b8', fontSize: 13 };

// ─── Sub-components ────────────────────────────────────────────────────────────

function GlassCard({ title, icon, count, children }: { title: string; icon?: string; count?: number; children: React.ReactNode }) {
  return (
    <div style={{ background: 'rgba(255,255,255,0.04)', borderRadius: 16, border: '1px solid rgba(255,255,255,0.08)', overflow: 'hidden' }}>
      <div style={{ padding: '14px 20px', borderBottom: '1px solid rgba(255,255,255,0.06)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {icon && <span style={{ fontSize: 16 }}>{icon}</span>}
          <span style={{ fontSize: 14, fontWeight: 700, color: '#f1f5f9' }}>{title}</span>
        </div>
        {count != null && (
          <span style={{ fontSize: 11, background: 'rgba(255,255,255,0.06)', color: '#64748b', borderRadius: 20, padding: '3px 10px', fontWeight: 600 }}>
            {count} record{count !== 1 ? 's' : ''}
          </span>
        )}
      </div>
      {children}
    </div>
  );
}

function Th({ children }: { children: React.ReactNode }) {
  return (
    <th style={{ padding: '11px 16px', textAlign: 'left', fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', color: '#475569', whiteSpace: 'nowrap' }}>
      {children}
    </th>
  );
}

function Td({ children, center, right }: { children: React.ReactNode; center?: boolean; right?: boolean }) {
  return (
    <td style={{ ...tdStyle, textAlign: center ? 'center' : right ? 'right' : 'left' }}>
      {children}
    </td>
  );
}

function StatusBadge({ status }: { status: string }) {
  const s = status?.toUpperCase().replace(/ /g, '_');
  const cfg: Record<string, { bg: string; color: string }> = {
    COMPLETED:        { bg: 'rgba(16,185,129,0.15)',  color: '#34d399' },
    CANCELLED:        { bg: 'rgba(239,68,68,0.15)',   color: '#f87171' },
    SCHEDULED:        { bg: 'rgba(99,102,241,0.15)',  color: '#a5b4fc' },
    PENDING:          { bg: 'rgba(245,158,11,0.15)',  color: '#fbbf24' },
    IN_PROGRESS:      { bg: 'rgba(14,165,233,0.15)',  color: '#38bdf8' },
    SAMPLE_COLLECTED: { bg: 'rgba(168,85,247,0.15)',  color: '#c084fc' },
  };
  const style = cfg[s] ?? { bg: 'rgba(255,255,255,0.06)', color: '#94a3b8' };
  return (
    <span style={{ display: 'inline-block', padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 700, background: style.bg, color: style.color, whiteSpace: 'nowrap' }}>
      {status}
    </span>
  );
}

function TypeBadge({ label }: { label: string }) {
  const colors: Record<string, string> = {
    'Checkup': '#38bdf8', 'Consultation': '#a78bfa', 'Follow Up': '#34d399',
    'Emergency': '#f87171', 'Session': '#fb923c', 'Operation': '#e879f9',
  };
  const color = colors[label] ?? '#94a3b8';
  return <span style={{ fontWeight: 600, color, fontSize: 12 }}>{label}</span>;
}

function StatItem({ label, value, color, bold }: { label: string; value: string; color?: string; bold?: boolean }) {
  return (
    <>
      <span style={{ color: '#475569', fontSize: 11 }}>{label}</span>
      <span style={{ color: color ?? '#e2e8f0', fontWeight: bold ? 700 : 500, fontSize: 12 }}>{value}</span>
    </>
  );
}

function EmptyState({ msg }: { msg: string }) {
  return (
    <div style={{ padding: '40px 24px', textAlign: 'center' }}>
      <div style={{ fontSize: 36, marginBottom: 10 }}>📭</div>
      <p style={{ color: '#475569', fontSize: 13, fontWeight: 500 }}>{msg}</p>
    </div>
  );
}

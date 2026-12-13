'use client';

import { useState, useEffect, useCallback } from 'react';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const STATUS_CONFIG = {
  AVAILABLE:     { label: 'Available',     bg: 'bg-emerald-100', text: 'text-emerald-800', dot: 'bg-emerald-500' },
  NOT_AVAILABLE: { label: 'Not Available', bg: 'bg-red-100',     text: 'text-red-800',     dot: 'bg-red-500'     },
};

const EMPTY_FORM = {
  testName: '', category: '', price: '', description: '', status: 'AVAILABLE',
};

// ---------------------------------------------------------------------------
// Shared sub-components
// ---------------------------------------------------------------------------
function StatusBadge({ status }) {
  const cfg = STATUS_CONFIG[status] ?? STATUS_CONFIG.AVAILABLE;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${cfg.bg} ${cfg.text}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
      {cfg.label}
    </span>
  );
}

function Spinner({ size = 'sm' }) {
  const s = size === 'sm' ? 'w-4 h-4' : 'w-6 h-6';
  return (
    <svg className={`animate-spin ${s}`} fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );
}

function Toast({ message, type, onClose }) {
  useEffect(() => {
    const t = setTimeout(onClose, 4000);
    return () => clearTimeout(t);
  }, [onClose]);
  const colors = type === 'success'
    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
    : 'bg-red-50 border-red-200 text-red-800';
  const icon = type === 'success' ? '✓' : '✕';
  return (
    <div className={`fixed top-4 right-4 z-[100] flex items-center gap-3 px-4 py-3 rounded-xl border shadow-lg max-w-sm ${colors}`}>
      <span className="text-lg font-bold">{icon}</span>
      <p className="text-sm font-medium flex-1">{message}</p>
      <button onClick={onClose} className="text-current opacity-60 hover:opacity-100 text-lg leading-none">×</button>
    </div>
  );
}

function StatCard({ label, value, colorClass, icon }) {
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 flex items-center gap-4">
      <div className={`w-12 h-12 rounded-xl flex items-center justify-center text-white text-xl ${colorClass}`}>
        {icon}
      </div>
      <div>
        <p className="text-2xl font-bold text-gray-900">{value}</p>
        <p className="text-sm text-gray-500 font-medium">{label}</p>
      </div>
    </div>
  );
}

function ConfirmDialog({ title, message, onConfirm, onCancel, loading }) {
  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
        <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-4">
          <span className="text-red-600 text-2xl">⚠</span>
        </div>
        <h3 className="text-lg font-bold text-gray-900 text-center mb-2">{title}</h3>
        <p className="text-gray-500 text-sm text-center mb-6">{message}</p>
        <div className="flex gap-3">
          <button onClick={onCancel} disabled={loading} className="flex-1 px-4 py-2.5 border border-gray-200 text-gray-700 rounded-xl font-medium hover:bg-gray-50 transition disabled:opacity-50">Cancel</button>
          <button onClick={onConfirm} disabled={loading} className="flex-1 px-4 py-2.5 bg-red-600 text-white rounded-xl font-medium hover:bg-red-700 transition flex items-center justify-center gap-2 disabled:opacity-50">
            {loading && <Spinner />}
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Test Form Modal
// ---------------------------------------------------------------------------
function TestModal({ mode, initialData, onSave, onClose }) {
  const [form, setForm] = useState(initialData ? {
    testName:    initialData.testName,
    category:    initialData.category,
    price:       initialData.price ?? '',
    description: initialData.description ?? '',
    status:      initialData.status,
  } : EMPTY_FORM);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors]   = useState({});

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const validate = () => {
    const e = {};
    if (!form.testName?.trim())  e.testName  = 'Test name is required';
    if (!form.category?.trim())  e.category  = 'Category is required';
    if (form.price !== '' && form.price < 0) e.price = 'Price cannot be negative';
    return e;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length) { setErrors(errs); return; }

    setLoading(true);
    const payload = {
      ...form,
      price: form.price !== '' ? parseFloat(form.price) : null,
    };

    const url    = mode === 'edit' ? `/api/admin/inventory/tests/${initialData.id}` : '/api/admin/inventory/tests';
    const method = mode === 'edit' ? 'PUT' : 'POST';

    try {
      const res  = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Failed to save');
      onSave(data.data, mode === 'edit' ? 'Test updated successfully!' : 'Test added successfully!');
    } catch (err) {
      setErrors({ submit: err.message });
    } finally {
      setLoading(false);
    }
  };

  const inputCls = (f) =>
    `w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition ${errors[f] ? 'border-red-400 bg-red-50' : 'border-gray-200 bg-gray-50'}`;

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-start justify-center z-50 p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl my-8">
        <div className="flex items-center justify-between p-6 border-b border-gray-100">
          <div>
            <h2 className="text-xl font-bold text-gray-900">{mode === 'edit' ? 'Edit Lab Test' : 'Add New Lab Test'}</h2>
            <p className="text-sm text-gray-500 mt-0.5">Fill in the laboratory test details</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition text-xl">×</button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errors.submit && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">{errors.submit}</div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5">Test Name <span className="text-red-500">*</span></label>
              <input id="test-name" type="text" value={form.testName} onChange={e => set('testName', e.target.value)} className={inputCls('testName')} placeholder="e.g. Complete Blood Count" />
              {errors.testName && <p className="text-red-500 text-xs mt-1">{errors.testName}</p>}
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5">Category <span className="text-red-500">*</span></label>
              <input id="test-category" type="text" value={form.category} onChange={e => set('category', e.target.value)} className={inputCls('category')} placeholder="e.g. Hematology" />
              {errors.category && <p className="text-red-500 text-xs mt-1">{errors.category}</p>}
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5">Price (PKR)</label>
              <input id="test-price" type="number" min="0" step="0.01" value={form.price} onChange={e => set('price', e.target.value)} className={inputCls('price')} placeholder="e.g. 500" />
              {errors.price && <p className="text-red-500 text-xs mt-1">{errors.price}</p>}
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5">Status</label>
              <select id="test-status" value={form.status} onChange={e => set('status', e.target.value)} className={inputCls('status')}>
                <option value="AVAILABLE">Available</option>
                <option value="NOT_AVAILABLE">Not Available</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1.5">Description</label>
            <textarea id="test-desc" rows={3} value={form.description} onChange={e => set('description', e.target.value)} className={inputCls('description')} placeholder="Optional notes about the test..." />
          </div>

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} disabled={loading} className="flex-1 px-4 py-2.5 border border-gray-200 text-gray-700 rounded-xl font-medium hover:bg-gray-50 transition disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={loading} className="flex-1 px-4 py-2.5 bg-indigo-600 text-white rounded-xl font-semibold hover:bg-indigo-700 transition flex items-center justify-center gap-2 disabled:opacity-50">
              {loading && <Spinner />}
              {mode === 'edit' ? 'Save Changes' : 'Add Test'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sort icon
// ---------------------------------------------------------------------------
function SortIcon({ field, sortBy, sortOrder }) {
  if (sortBy !== field) return <span className="text-gray-300 ml-1">↕</span>;
  return <span className="text-indigo-500 ml-1">{sortOrder === 'asc' ? '↑' : '↓'}</span>;
}

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------
export default function LabTestInventoryPage() {
  const [tests, setTests]           = useState([]);
  const [meta, setMeta]             = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [loading, setLoading]       = useState(true);
  const [search, setSearch]         = useState('');
  const [statusFilter, setStatus]   = useState('ALL');
  const [sortBy, setSortBy]         = useState('updatedAt');
  const [sortOrder, setSortOrder]   = useState('desc');
  const [page, setPage]             = useState(1);

  const [modal, setModal]           = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [toast, setToast]           = useState(null);

  const showToast = (message, type = 'success') => setToast({ message, type });
  const closeToast = () => setToast(null);

  // ── Fetch ────────────────────────────────────────────────────────────────
  const fetchTests = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page, limit: 10, search, status: statusFilter, sortBy, sortOrder });
      const res  = await fetch(`/api/admin/inventory/tests?${params}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setTests(data.data);
      setMeta(data.meta);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, sortBy, sortOrder]);

  useEffect(() => {
    const pending = setTimeout(fetchTests, 0);
    return () => clearTimeout(pending);
  }, [fetchTests]);

  // Debounce search
  const [searchInput, setSearchInput] = useState('');
  useEffect(() => {
    const t = setTimeout(() => { setSearch(searchInput); setPage(1); }, 400);
    return () => clearTimeout(t);
  }, [searchInput]);

  // ── Sort toggle ──────────────────────────────────────────────────────────
  const toggleSort = (field) => {
    if (sortBy === field) setSortOrder(o => o === 'asc' ? 'desc' : 'asc');
    else { setSortBy(field); setSortOrder('asc'); }
    setPage(1);
  };

  // ── Stats ────────────────────────────────────────────────────────────────
  const available    = tests.filter(t => t.status === 'AVAILABLE').length;
  const notAvailable = tests.filter(t => t.status === 'NOT_AVAILABLE').length;

  // ── Delete ───────────────────────────────────────────────────────────────
  const handleDelete = async () => {
    setActionLoading(true);
    try {
      const res  = await fetch(`/api/admin/inventory/tests/${modal.data.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Failed');
      showToast('Test deleted successfully!');
      setModal(null);
      fetchTests();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSave = (_, message) => {
    showToast(message);
    setModal(null);
    fetchTests();
  };

  const thCls = 'px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap cursor-pointer select-none hover:text-gray-700 transition';

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Toast */}
      {toast && <Toast message={toast.message} type={toast.type} onClose={closeToast} />}

      {/* Modals */}
      {modal?.type === 'add'    && <TestModal mode="add"  initialData={null}       onSave={handleSave} onClose={() => setModal(null)} />}
      {modal?.type === 'edit'   && <TestModal mode="edit" initialData={modal.data} onSave={handleSave} onClose={() => setModal(null)} />}
      {modal?.type === 'delete' && (
        <ConfirmDialog
          title="Delete Lab Test"
          message={`Are you sure you want to delete "${modal.data.testName}"? This action cannot be undone.`}
          onConfirm={handleDelete}
          onCancel={() => setModal(null)}
          loading={actionLoading}
        />
      )}

      {/* Header */}
      <div className="bg-white border-b border-gray-200 sticky top-0 z-30">
        <div className="max-w-screen-xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Laboratory Tests</h1>
            <p className="text-sm text-gray-500 mt-0.5">Manage hospital laboratory test catalogue and availability</p>
          </div>
          <button
            id="add-test-btn"
            onClick={() => setModal({ type: 'add' })}
            className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 text-white rounded-xl font-semibold hover:bg-indigo-700 transition shadow-sm text-sm"
          >
            <span className="text-lg leading-none">+</span>
            Add Test
          </button>
        </div>
      </div>

      <div className="max-w-screen-xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <StatCard label="Total Tests"   value={meta.total}    colorClass="bg-indigo-500"  icon="🧪" />
          <StatCard label="Available"     value={available}     colorClass="bg-emerald-500" icon="✓"  />
          <StatCard label="Not Available" value={notAvailable}  colorClass="bg-red-500"     icon="✕"  />
        </div>

        {/* Search + Filter */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center">
            <div className="relative flex-1 max-w-sm">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">🔍</span>
              <input
                id="test-search"
                type="text"
                placeholder="Search by test name or category..."
                value={searchInput}
                onChange={e => setSearchInput(e.target.value)}
                className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-gray-50"
              />
            </div>
            <div className="flex gap-2 flex-wrap">
              {['ALL', 'AVAILABLE', 'NOT_AVAILABLE'].map(s => {
                const active = statusFilter === s;
                const activeClass = s === 'ALL' ? 'bg-gray-800 text-white'
                  : s === 'AVAILABLE' ? 'bg-emerald-100 text-emerald-800 font-semibold'
                  : 'bg-red-100 text-red-800 font-semibold';
                return (
                  <button
                    key={s}
                    id={`test-filter-${s.toLowerCase()}`}
                    onClick={() => { setStatus(s); setPage(1); }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${active ? activeClass : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                  >
                    {s === 'ALL' ? 'All Tests' : s === 'AVAILABLE' ? 'Available' : 'Not Available'}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/70">
                  <th className={thCls} onClick={() => toggleSort('id')}>ID <SortIcon field="id" sortBy={sortBy} sortOrder={sortOrder} /></th>
                  <th className={thCls} onClick={() => toggleSort('testName')}>Test Name <SortIcon field="testName" sortBy={sortBy} sortOrder={sortOrder} /></th>
                  <th className={thCls} onClick={() => toggleSort('category')}>Category <SortIcon field="category" sortBy={sortBy} sortOrder={sortOrder} /></th>
                  <th className={thCls} onClick={() => toggleSort('price')}>Price <SortIcon field="price" sortBy={sortBy} sortOrder={sortOrder} /></th>
                  <th className={thCls} onClick={() => toggleSort('status')}>Status <SortIcon field="status" sortBy={sortBy} sortOrder={sortOrder} /></th>
                  <th className={thCls} onClick={() => toggleSort('updatedAt')}>Last Updated <SortIcon field="updatedAt" sortBy={sortBy} sortOrder={sortOrder} /></th>
                  <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      {Array.from({ length: 7 }).map((_, j) => (
                        <td key={j} className="px-4 py-4">
                          <div className="h-4 bg-gray-100 rounded-lg" style={{ width: `${60 + Math.random() * 40}%` }} />
                        </td>
                      ))}
                    </tr>
                  ))
                ) : tests.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-16 text-center">
                      <div className="text-5xl mb-3">🧪</div>
                      <p className="text-gray-500 font-medium">No lab tests found</p>
                      <p className="text-gray-400 text-sm mt-1">Try adjusting your search or filters</p>
                    </td>
                  </tr>
                ) : (
                  tests.map(test => (
                    <tr key={test.id} className="hover:bg-indigo-50/30 transition-colors">
                      <td className="px-4 py-3.5 text-xs font-mono text-gray-400">#{test.id}</td>
                      <td className="px-4 py-3.5">
                        <p className="text-sm font-semibold text-gray-900">{test.testName}</p>
                        {test.description && (
                          <p className="text-xs text-gray-400 mt-0.5 max-w-xs truncate">{test.description}</p>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="inline-block px-2.5 py-0.5 bg-indigo-50 text-indigo-700 text-xs font-medium rounded-lg">
                          {test.category}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-sm font-semibold text-gray-900">
                        {test.price != null ? `PKR ${test.price.toLocaleString()}` : '—'}
                      </td>
                      <td className="px-4 py-3.5"><StatusBadge status={test.status} /></td>
                      <td className="px-4 py-3.5 text-xs text-gray-400 whitespace-nowrap">
                        {new Date(test.updatedAt).toLocaleDateString()} {new Date(test.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            id={`edit-test-${test.id}`}
                            onClick={() => setModal({ type: 'edit', data: test })}
                            className="px-2.5 py-1.5 text-xs font-medium text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition"
                          >
                            Edit
                          </button>
                          <button
                            id={`delete-test-${test.id}`}
                            onClick={() => setModal({ type: 'delete', data: test })}
                            className="px-2.5 py-1.5 text-xs font-medium text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {!loading && meta.totalPages > 1 && (
            <div className="px-4 py-4 border-t border-gray-100 flex items-center justify-between">
              <p className="text-sm text-gray-500">
                Showing {((meta.page - 1) * meta.limit) + 1}–{Math.min(meta.page * meta.limit, meta.total)} of {meta.total} tests
              </p>
              <div className="flex gap-2">
                <button
                  id="test-prev-page"
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={meta.page <= 1}
                  className="px-3 py-1.5 border border-gray-200 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-50 transition disabled:opacity-40"
                >
                  ← Prev
                </button>
                {Array.from({ length: Math.min(5, meta.totalPages) }, (_, i) => {
                  const start = Math.max(1, Math.min(meta.page - 2, meta.totalPages - 4));
                  const p = start + i;
                  return (
                    <button
                      key={p}
                      onClick={() => setPage(p)}
                      className={`w-8 h-8 rounded-lg text-sm font-medium transition ${p === meta.page ? 'bg-indigo-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
                    >
                      {p}
                    </button>
                  );
                })}
                <button
                  id="test-next-page"
                  onClick={() => setPage(p => Math.min(meta.totalPages, p + 1))}
                  disabled={meta.page >= meta.totalPages}
                  className="px-3 py-1.5 border border-gray-200 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-50 transition disabled:opacity-40"
                >
                  Next →
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

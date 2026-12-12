'use client';

import { useState, useEffect, useCallback } from 'react';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const STATUS_CONFIG = {
  AVAILABLE:    { label: 'Available',    bg: 'bg-emerald-100', text: 'text-emerald-800', dot: 'bg-emerald-500' },
  LOW_STOCK:    { label: 'Low Stock',    bg: 'bg-amber-100',   text: 'text-amber-800',   dot: 'bg-amber-500'   },
  OUT_OF_STOCK: { label: 'Out of Stock', bg: 'bg-red-100',     text: 'text-red-800',     dot: 'bg-red-500'     },
  DISCONTINUED: { label: 'Discontinued', bg: 'bg-gray-100',    text: 'text-gray-600',    dot: 'bg-gray-400'    },
};

const DOSAGE_FORMS = ['Tablet', 'Capsule', 'Syrup', 'Injection', 'Cream', 'Ointment', 'Drops', 'Inhaler', 'Patch', 'Suppository', 'Other'];

const EMPTY_FORM = {
  medicineName: '', genericName: '', strength: '', dosageForm: '',
  manufacturer: '', description: '', stock: 0, minimumStock: 10, status: 'AVAILABLE',
};

// ---------------------------------------------------------------------------
// Helpers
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
    <div className={`fixed top-4 right-4 z-[100] flex items-center gap-3 px-4 py-3 rounded-xl border shadow-lg max-w-sm animate-slide-in ${colors}`}>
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
          <button
            onClick={onCancel}
            disabled={loading}
            className="flex-1 px-4 py-2.5 border border-gray-200 text-gray-700 rounded-xl font-medium hover:bg-gray-50 transition disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={loading}
            className="flex-1 px-4 py-2.5 bg-red-600 text-white rounded-xl font-medium hover:bg-red-700 transition flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {loading && <Spinner />}
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Medicine Form Modal
// ---------------------------------------------------------------------------
function MedicineModal({ mode, initialData, onSave, onClose }) {
  const [form, setForm] = useState(initialData ?? EMPTY_FORM);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const validate = () => {
    const e = {};
    if (!form.medicineName?.trim()) e.medicineName = 'Medicine name is required';
    if (!form.strength?.trim())     e.strength     = 'Strength is required';
    if (!form.dosageForm?.trim())   e.dosageForm   = 'Dosage form is required';
    if (form.stock < 0)             e.stock        = 'Stock cannot be negative';
    if (form.minimumStock < 0)      e.minimumStock = 'Minimum stock cannot be negative';
    return e;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length) { setErrors(errs); return; }

    setLoading(true);
    const payload = {
      ...form,
      stock:        parseInt(form.stock,        10),
      minimumStock: parseInt(form.minimumStock, 10),
    };

    const url    = mode === 'edit' ? `/api/admin/inventory/medicines/${initialData.id}` : '/api/admin/inventory/medicines';
    const method = mode === 'edit' ? 'PUT' : 'POST';

    try {
      const res  = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Failed to save');
      onSave(data.data, mode === 'edit' ? 'Medicine updated successfully!' : 'Medicine added successfully!');
    } catch (err) {
      setErrors({ submit: err.message });
    } finally {
      setLoading(false);
    }
  };

  const inputCls = (f) =>
    `w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition ${errors[f] ? 'border-red-400 bg-red-50' : 'border-gray-200 bg-gray-50'}`;

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-start justify-center z-50 p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl my-8">
        <div className="flex items-center justify-between p-6 border-b border-gray-100">
          <div>
            <h2 className="text-xl font-bold text-gray-900">{mode === 'edit' ? 'Edit Medicine' : 'Add New Medicine'}</h2>
            <p className="text-sm text-gray-500 mt-0.5">Fill in the medicine details below</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition text-xl">×</button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {errors.submit && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">{errors.submit}</div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5">Medicine Name <span className="text-red-500">*</span></label>
              <input id="med-name" type="text" value={form.medicineName} onChange={e => set('medicineName', e.target.value)} className={inputCls('medicineName')} placeholder="e.g. Amoxicillin" />
              {errors.medicineName && <p className="text-red-500 text-xs mt-1">{errors.medicineName}</p>}
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5">Generic Name</label>
              <input id="med-generic" type="text" value={form.genericName} onChange={e => set('genericName', e.target.value)} className={inputCls('genericName')} placeholder="e.g. Amoxicillin Trihydrate" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5">Strength <span className="text-red-500">*</span></label>
              <input id="med-strength" type="text" value={form.strength} onChange={e => set('strength', e.target.value)} className={inputCls('strength')} placeholder="e.g. 500mg" />
              {errors.strength && <p className="text-red-500 text-xs mt-1">{errors.strength}</p>}
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5">Dosage Form <span className="text-red-500">*</span></label>
              <select id="med-form" value={form.dosageForm} onChange={e => set('dosageForm', e.target.value)} className={inputCls('dosageForm')}>
                <option value="">Select form...</option>
                {DOSAGE_FORMS.map(f => <option key={f} value={f}>{f}</option>)}
              </select>
              {errors.dosageForm && <p className="text-red-500 text-xs mt-1">{errors.dosageForm}</p>}
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5">Manufacturer</label>
              <input id="med-mfr" type="text" value={form.manufacturer} onChange={e => set('manufacturer', e.target.value)} className={inputCls('manufacturer')} placeholder="e.g. GlaxoSmithKline" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5">Status</label>
              <select id="med-status" value={form.status} onChange={e => set('status', e.target.value)} className={inputCls('status')}>
                <option value="AVAILABLE">Available</option>
                <option value="LOW_STOCK">Low Stock</option>
                <option value="OUT_OF_STOCK">Out of Stock</option>
                <option value="DISCONTINUED">Discontinued</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5">Quantity In Stock <span className="text-red-500">*</span></label>
              <input id="med-stock" type="number" min="0" value={form.stock} onChange={e => set('stock', e.target.value)} className={inputCls('stock')} />
              {errors.stock && <p className="text-red-500 text-xs mt-1">{errors.stock}</p>}
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5">Minimum Stock <span className="text-red-500">*</span></label>
              <input id="med-minstock" type="number" min="0" value={form.minimumStock} onChange={e => set('minimumStock', e.target.value)} className={inputCls('minimumStock')} />
              {errors.minimumStock && <p className="text-red-500 text-xs mt-1">{errors.minimumStock}</p>}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1.5">Description</label>
            <textarea id="med-desc" rows={3} value={form.description} onChange={e => set('description', e.target.value)} className={inputCls('description')} placeholder="Optional notes or usage details..." />
          </div>

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} disabled={loading} className="flex-1 px-4 py-2.5 border border-gray-200 text-gray-700 rounded-xl font-medium hover:bg-gray-50 transition disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={loading} className="flex-1 px-4 py-2.5 bg-blue-600 text-white rounded-xl font-semibold hover:bg-blue-700 transition flex items-center justify-center gap-2 disabled:opacity-50">
              {loading && <Spinner />}
              {mode === 'edit' ? 'Save Changes' : 'Add Medicine'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Restock Modal
// ---------------------------------------------------------------------------
function RestockModal({ medicine, onSave, onClose }) {
  const [qty, setQty] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (qty < 1) { setError('Quantity must be at least 1'); return; }
    setLoading(true);
    try {
      const res  = await fetch(`/api/admin/inventory/medicines/${medicine.id}/restock`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantity: parseInt(qty, 10) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Failed to restock');
      onSave(data.data, data.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="text-lg font-bold text-gray-900">Restock Medicine</h3>
            <p className="text-sm text-gray-500 mt-0.5">{medicine.medicineName}</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 text-gray-400 text-xl">×</button>
        </div>

        <div className="bg-gray-50 rounded-xl p-4 mb-5 flex items-center justify-between">
          <span className="text-sm text-gray-600 font-medium">Current Stock</span>
          <span className="text-2xl font-bold text-gray-900">{medicine.stock}</span>
        </div>

        {error && <p className="text-red-600 text-sm mb-3">{error}</p>}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1.5">Units to Add <span className="text-red-500">*</span></label>
            <input
              id="restock-qty"
              type="number"
              min="1"
              value={qty}
              onChange={e => setQty(e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50"
            />
            <p className="text-xs text-gray-400 mt-1">New stock will be: {medicine.stock + (parseInt(qty, 10) || 0)}</p>
          </div>
          <div className="flex gap-3">
            <button type="button" onClick={onClose} disabled={loading} className="flex-1 px-4 py-2.5 border border-gray-200 text-gray-700 rounded-xl font-medium hover:bg-gray-50 transition disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={loading} className="flex-1 px-4 py-2.5 bg-emerald-600 text-white rounded-xl font-semibold hover:bg-emerald-700 transition flex items-center justify-center gap-2 disabled:opacity-50">
              {loading && <Spinner />}
              Restock
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Table sort icon
// ---------------------------------------------------------------------------
function SortIcon({ field, sortBy, sortOrder }) {
  if (sortBy !== field) return <span className="text-gray-300 ml-1">↕</span>;
  return <span className="text-blue-500 ml-1">{sortOrder === 'asc' ? '↑' : '↓'}</span>;
}

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------
export default function MedicineInventoryPage() {
  const [medicines, setMedicines]   = useState([]);
  const [meta, setMeta]             = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [loading, setLoading]       = useState(true);
  const [search, setSearch]         = useState('');
  const [statusFilter, setStatus]   = useState('ALL');
  const [sortBy, setSortBy]         = useState('updatedAt');
  const [sortOrder, setSortOrder]   = useState('desc');
  const [page, setPage]             = useState(1);

  const [modal, setModal]           = useState(null); // null | { type: 'add'|'edit'|'restock'|'delete', data? }
  const [actionLoading, setActionLoading] = useState(false);
  const [toast, setToast]           = useState(null); // { message, type }

  const showToast = (message, type = 'success') => setToast({ message, type });
  const closeToast = () => setToast(null);

  // ── Fetch ───────────────────────────────────────────────────────────────
  const fetchMedicines = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page, limit: 10, search, status: statusFilter, sortBy, sortOrder,
      });
      const res  = await fetch(`/api/admin/inventory/medicines?${params}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setMedicines(data.data);
      setMeta(data.meta);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, sortBy, sortOrder]);

  useEffect(() => { fetchMedicines(); }, [fetchMedicines]);

  // Debounce search
  const [searchInput, setSearchInput] = useState('');
  useEffect(() => {
    const t = setTimeout(() => { setSearch(searchInput); setPage(1); }, 400);
    return () => clearTimeout(t);
  }, [searchInput]);

  // ── Sort toggle ─────────────────────────────────────────────────────────
  const toggleSort = (field) => {
    if (sortBy === field) setSortOrder(o => o === 'asc' ? 'desc' : 'asc');
    else { setSortBy(field); setSortOrder('asc'); }
    setPage(1);
  };

  // ── Stats ───────────────────────────────────────────────────────────────
  const stats = {
    total:       meta.total,
    available:   medicines.filter(m => m.status === 'AVAILABLE').length,
    lowStock:    medicines.filter(m => m.status === 'LOW_STOCK').length,
    outOfStock:  medicines.filter(m => m.status === 'OUT_OF_STOCK').length,
    discontinued:medicines.filter(m => m.status === 'DISCONTINUED').length,
  };

  // ── Status action ────────────────────────────────────────────────────────
  const handleStatusAction = async (medicine, newStatus) => {
    setActionLoading(true);
    try {
      const res  = await fetch(`/api/admin/inventory/medicines/${medicine.id}/status`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Failed');
      showToast(data.message);
      fetchMedicines();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // ── Delete ───────────────────────────────────────────────────────────────
  const handleDelete = async () => {
    setActionLoading(true);
    try {
      const res  = await fetch(`/api/admin/inventory/medicines/${modal.data.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Failed');
      showToast('Medicine deleted successfully!');
      setModal(null);
      fetchMedicines();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // ── Save (add/edit) ───────────────────────────────────────────────────────
  const handleSave = (_, message) => {
    showToast(message);
    setModal(null);
    fetchMedicines();
  };

  // ── Restock save ──────────────────────────────────────────────────────────
  const handleRestockSave = (_, message) => {
    showToast(message);
    setModal(null);
    fetchMedicines();
  };

  const thCls = 'px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap cursor-pointer select-none hover:text-gray-700 transition';

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Toast */}
      {toast && <Toast message={toast.message} type={toast.type} onClose={closeToast} />}

      {/* Modals */}
      {modal?.type === 'add' && (
        <MedicineModal mode="add" initialData={null} onSave={handleSave} onClose={() => setModal(null)} />
      )}
      {modal?.type === 'edit' && (
        <MedicineModal mode="edit" initialData={modal.data} onSave={handleSave} onClose={() => setModal(null)} />
      )}
      {modal?.type === 'restock' && (
        <RestockModal medicine={modal.data} onSave={handleRestockSave} onClose={() => setModal(null)} />
      )}
      {modal?.type === 'delete' && (
        <ConfirmDialog
          title="Delete Medicine"
          message={`Are you sure you want to delete "${modal.data.medicineName}"? This action cannot be undone.`}
          onConfirm={handleDelete}
          onCancel={() => setModal(null)}
          loading={actionLoading}
        />
      )}

      {/* Header */}
      <div className="bg-white border-b border-gray-200 sticky top-0 z-30">
        <div className="max-w-screen-xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Medicine Inventory</h1>
            <p className="text-sm text-gray-500 mt-0.5">Manage hospital medicine stock and availability</p>
          </div>
          <button
            id="add-medicine-btn"
            onClick={() => setModal({ type: 'add' })}
            className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 text-white rounded-xl font-semibold hover:bg-blue-700 transition shadow-sm text-sm"
          >
            <span className="text-lg leading-none">+</span>
            Add Medicine
          </button>
        </div>
      </div>

      <div className="max-w-screen-xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard label="Total Medicines" value={meta.total}           colorClass="bg-blue-500"    icon="💊" />
          <StatCard label="Available"        value={stats.available}     colorClass="bg-emerald-500" icon="✓"  />
          <StatCard label="Low Stock"         value={stats.lowStock}      colorClass="bg-amber-500"   icon="⚠"  />
          <StatCard label="Out of Stock"      value={stats.outOfStock}    colorClass="bg-red-500"     icon="✕"  />
        </div>

        {/* Search + Filter */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center">
            <div className="relative flex-1 max-w-sm">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">🔍</span>
              <input
                id="medicine-search"
                type="text"
                placeholder="Search by name, generic or manufacturer..."
                value={searchInput}
                onChange={e => setSearchInput(e.target.value)}
                className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50"
              />
            </div>
            <div className="flex gap-2 flex-wrap">
              {['ALL', 'AVAILABLE', 'LOW_STOCK', 'OUT_OF_STOCK', 'DISCONTINUED'].map(s => {
                const cfg = s === 'ALL' ? { label: 'All', bg: 'bg-gray-800 text-white', inactive: 'bg-gray-100 text-gray-600 hover:bg-gray-200' }
                  : { label: STATUS_CONFIG[s]?.label, bg: `${STATUS_CONFIG[s]?.bg} ${STATUS_CONFIG[s]?.text} font-semibold`, inactive: 'bg-gray-100 text-gray-600 hover:bg-gray-200' };
                return (
                  <button
                    key={s}
                    id={`filter-${s.toLowerCase()}`}
                    onClick={() => { setStatus(s); setPage(1); }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${statusFilter === s ? (s === 'ALL' ? 'bg-gray-800 text-white' : `${STATUS_CONFIG[s]?.bg} ${STATUS_CONFIG[s]?.text}`) : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                  >
                    {s === 'ALL' ? 'All' : STATUS_CONFIG[s]?.label}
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
                  <th className={thCls} onClick={() => toggleSort('medicineName')}>Medicine Name <SortIcon field="medicineName" sortBy={sortBy} sortOrder={sortOrder} /></th>
                  <th className={thCls}>Generic Name</th>
                  <th className={thCls} onClick={() => toggleSort('strength')}>Strength <SortIcon field="strength" sortBy={sortBy} sortOrder={sortOrder} /></th>
                  <th className={thCls}>Dosage Form</th>
                  <th className={thCls}>Manufacturer</th>
                  <th className={thCls} onClick={() => toggleSort('stock')}>In Stock <SortIcon field="stock" sortBy={sortBy} sortOrder={sortOrder} /></th>
                  <th className={thCls}>Min. Stock</th>
                  <th className={thCls} onClick={() => toggleSort('status')}>Status <SortIcon field="status" sortBy={sortBy} sortOrder={sortOrder} /></th>
                  <th className={thCls} onClick={() => toggleSort('updatedAt')}>Last Updated <SortIcon field="updatedAt" sortBy={sortBy} sortOrder={sortOrder} /></th>
                  <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      {Array.from({ length: 11 }).map((_, j) => (
                        <td key={j} className="px-4 py-4">
                          <div className="h-4 bg-gray-100 rounded-lg" style={{ width: `${60 + Math.random() * 40}%` }} />
                        </td>
                      ))}
                    </tr>
                  ))
                ) : medicines.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-16 text-center">
                      <div className="text-5xl mb-3">💊</div>
                      <p className="text-gray-500 font-medium">No medicines found</p>
                      <p className="text-gray-400 text-sm mt-1">Try adjusting your search or filters</p>
                    </td>
                  </tr>
                ) : (
                  medicines.map(med => (
                    <tr key={med.id} className="hover:bg-blue-50/30 transition-colors group">
                      <td className="px-4 py-3.5 text-xs font-mono text-gray-400">#{med.id}</td>
                      <td className="px-4 py-3.5">
                        <p className="text-sm font-semibold text-gray-900">{med.medicineName}</p>
                      </td>
                      <td className="px-4 py-3.5 text-sm text-gray-500">{med.genericName || '—'}</td>
                      <td className="px-4 py-3.5 text-sm text-gray-700 font-medium">{med.strength}</td>
                      <td className="px-4 py-3.5 text-sm text-gray-500">{med.dosageForm}</td>
                      <td className="px-4 py-3.5 text-sm text-gray-500">{med.manufacturer || '—'}</td>
                      <td className="px-4 py-3.5">
                        <span className={`text-sm font-bold ${med.stock === 0 ? 'text-red-600' : med.stock <= med.minimumStock ? 'text-amber-600' : 'text-gray-900'}`}>
                          {med.stock}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-sm text-gray-500">{med.minimumStock}</td>
                      <td className="px-4 py-3.5"><StatusBadge status={med.status} /></td>
                      <td className="px-4 py-3.5 text-xs text-gray-400 whitespace-nowrap">
                        {new Date(med.updatedAt).toLocaleDateString()} {new Date(med.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-end gap-1">
                          {/* Edit */}
                          <button
                            id={`edit-med-${med.id}`}
                            onClick={() => setModal({ type: 'edit', data: med })}
                            className="px-2.5 py-1.5 text-xs font-medium text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition"
                            title="Edit"
                          >
                            Edit
                          </button>
                          {/* Restock */}
                          <button
                            id={`restock-med-${med.id}`}
                            onClick={() => setModal({ type: 'restock', data: med })}
                            className="px-2.5 py-1.5 text-xs font-medium text-emerald-600 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition"
                            title="Restock"
                          >
                            Restock
                          </button>
                          {/* Mark Available */}
                          {med.status !== 'AVAILABLE' && (
                            <button
                              id={`available-med-${med.id}`}
                              onClick={() => handleStatusAction(med, 'AVAILABLE')}
                              disabled={actionLoading}
                              className="px-2.5 py-1.5 text-xs font-medium text-teal-600 bg-teal-50 hover:bg-teal-100 rounded-lg transition disabled:opacity-50"
                              title="Mark Available"
                            >
                              Available
                            </button>
                          )}
                          {/* Mark Out of Stock */}
                          {med.status !== 'OUT_OF_STOCK' && (
                            <button
                              id={`oos-med-${med.id}`}
                              onClick={() => handleStatusAction(med, 'OUT_OF_STOCK')}
                              disabled={actionLoading}
                              className="px-2.5 py-1.5 text-xs font-medium text-orange-600 bg-orange-50 hover:bg-orange-100 rounded-lg transition disabled:opacity-50"
                              title="Mark Out of Stock"
                            >
                              OOS
                            </button>
                          )}
                          {/* Discontinue */}
                          {med.status !== 'DISCONTINUED' && (
                            <button
                              id={`disc-med-${med.id}`}
                              onClick={() => handleStatusAction(med, 'DISCONTINUED')}
                              disabled={actionLoading}
                              className="px-2.5 py-1.5 text-xs font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg transition disabled:opacity-50"
                              title="Discontinue"
                            >
                              Disc.
                            </button>
                          )}
                          {/* Delete */}
                          <button
                            id={`delete-med-${med.id}`}
                            onClick={() => setModal({ type: 'delete', data: med })}
                            className="px-2.5 py-1.5 text-xs font-medium text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition"
                            title="Delete"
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
                Showing {((meta.page - 1) * meta.limit) + 1}–{Math.min(meta.page * meta.limit, meta.total)} of {meta.total} medicines
              </p>
              <div className="flex gap-2">
                <button
                  id="prev-page"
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
                      className={`w-8 h-8 rounded-lg text-sm font-medium transition ${p === meta.page ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
                    >
                      {p}
                    </button>
                  );
                })}
                <button
                  id="next-page"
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

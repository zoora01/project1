import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Filter,
  Plus,
  RefreshCw,
  Search,
  Truck,
} from 'lucide-react';
import apiClient from '../lib/apiClient';
import { useAuth } from '../contexts/AuthContext';
import {
  formatDate,
  formatDateTime,
  formatQuantity,
  getShipmentStatusInfo,
} from '../lib/formatters';
import type { Shipment } from '../types/shipment';
import ShipmentDetailModal from '../components/shipments/ShipmentDetailModal';
import CreateShipmentForm from '../components/shipments/CreateShipmentForm';

interface PaginatedResponse<T> {
  data: T[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

export default function ShipmentsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const canManage = isAdmin;

  // ── List state ────────────────────────────────────────────────────────────
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // ── UI state ──────────────────────────────────────────────────────────────
  const [showCreate, setShowCreate] = useState(false);
  const [selectedShipment, setSelectedShipment] = useState<Shipment | null>(null);

  // ── Action state ──────────────────────────────────────────────────────────
  const [dispatching, setDispatching] = useState(false);
  const [arriving, setArriving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // ── Fetch ─────────────────────────────────────────────────────────────────
  const fetchShipments = useCallback(async (p = 1) => {
    setLoading(true);
    setError(null);
    try {
      const params: Record<string, string | number> = { page: p, per_page: 15 };
      if (search) params.q = search;
      if (statusFilter) params.status = statusFilter;

      const res = await apiClient.get<PaginatedResponse<Shipment>>('/shipments', { params });
      setShipments(res.data.data ?? []);
      setPage(res.data.meta.current_page);
      setLastPage(res.data.meta.last_page);
      setTotal(res.data.meta.total);
    } catch {
      setError('Gagal memuat daftar pengiriman. Coba lagi.');
      setShipments([]);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => { fetchShipments(1); }, [fetchShipments]);

  // ── Status transitions ────────────────────────────────────────────────────
  async function handleDispatch(id: number) {
    setDispatching(true);
    setActionError(null);
    try {
      const res = await apiClient.post<{ data: Shipment }>(`/shipments/${id}/dispatch`);
      setSelectedShipment(res.data.data);
      fetchShipments(page);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string; errors?: Record<string, string[]> } } };
      const msgs = e?.response?.data?.errors
        ? Object.values(e.response.data.errors).flat().join(' ')
        : (e?.response?.data?.message ?? 'Gagal memberangkatkan pengiriman.');
      setActionError(msgs);
    } finally {
      setDispatching(false);
    }
  }

  async function handleArrive(id: number) {
    setArriving(true);
    setActionError(null);
    try {
      const res = await apiClient.post<{ data: Shipment }>(`/shipments/${id}/arrive`);
      setSelectedShipment(res.data.data);
      fetchShipments(page);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string; errors?: Record<string, string[]> } } };
      const msgs = e?.response?.data?.errors
        ? Object.values(e.response.data.errors).flat().join(' ')
        : (e?.response?.data?.message ?? 'Gagal menandai pengiriman tiba.');
      setActionError(msgs);
    } finally {
      setArriving(false);
    }
  }

  // ── View detail ───────────────────────────────────────────────────────────
  async function openDetail(id: number) {
    setActionError(null);
    try {
      const res = await apiClient.get<{ data: Shipment }>(`/shipments/${id}`);
      setSelectedShipment(res.data.data);
    } catch {
      setActionError('Gagal memuat detail pengiriman.');
    }
  }

  // ── Create success ────────────────────────────────────────────────────────
  function onCreated() {
    setShowCreate(false);
    fetchShipments(1);
  }

  // ── If showing create form ────────────────────────────────────────────────
  if (showCreate) {
    return <CreateShipmentForm onBack={() => setShowCreate(false)} onCreated={onCreated} />;
  }

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <div className="sf-page-content">
      {/* Page header */}
      <div className="sf-page-header">
        <div>
          <h1 className="sf-page-title">
            <Truck size={20} style={{ display: 'inline', marginRight: '0.4rem', verticalAlign: 'middle' }} />
            Pengiriman Barang
          </h1>
          <p className="sf-page-subtitle">
            {canManage
              ? 'Kelola pengiriman produk dari supplier ke restoran pelanggan.'
              : 'Pantau status pengiriman produk untuk pesanan Anda.'}
          </p>
        </div>
        {canManage && (
          <button className="sf-btn sf-btn-primary" onClick={() => setShowCreate(true)}>
            <Plus size={15} /> Buat Pengiriman
          </button>
        )}
      </div>

      {/* Action error banner */}
      {actionError && (
        <div className="sf-alert sf-alert-error" style={{ marginBottom: '1rem' }}>
          <AlertCircle size={15} /> {actionError}
          <button onClick={() => setActionError(null)} style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer' }}>×</button>
        </div>
      )}

      {/* Filter bar */}
      <div className="sf-filters-bar">
        <div className="sf-search-wrapper">
          <Search size={15} className="sf-search-icon" />
          <input
            type="text"
            className="sf-input sf-search-input"
            placeholder="Cari no. pengiriman, kurir, no. PO…"
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1); }}
          />
        </div>
        <div className="sf-filter-group">
          <Filter size={15} style={{ color: 'var(--sf-text-muted)' }} />
          <select
            className="sf-select"
            value={statusFilter}
            onChange={e => { setStatusFilter(e.target.value); setPage(1); }}
          >
            <option value="">Semua Status</option>
            <option value="PREPARING">Persiapan</option>
            <option value="IN_TRANSIT">Dalam Perjalanan</option>
            <option value="ARRIVED">Tiba di Lokasi</option>
          </select>
        </div>
        <button
          className="sf-btn sf-btn-ghost"
          onClick={() => fetchShipments(page)}
          disabled={loading}
          title="Muat ulang data"
        >
          <RefreshCw size={14} className={loading ? 'sf-spin' : ''} />
        </button>
      </div>

      {/* Table */}
      <div className="sf-card">
        {loading ? (
          <div className="sf-empty-state" style={{ padding: '3rem' }}>
            <div className="sf-loading-spinner" />
            <p>Memuat data pengiriman…</p>
          </div>
        ) : error ? (
          <div className="sf-empty-state" style={{ padding: '3rem' }}>
            <AlertCircle size={36} style={{ color: 'var(--sf-error-text)', opacity: 0.5 }} />
            <p>{error}</p>
            <button className="sf-btn sf-btn-ghost" onClick={() => fetchShipments(1)}>Coba Lagi</button>
          </div>
        ) : shipments.length === 0 ? (
          <div className="sf-empty-state" style={{ padding: '3rem' }}>
            <Truck size={36} style={{ opacity: 0.3 }} />
            <p>
              {search || statusFilter
                ? 'Tidak ada pengiriman yang cocok dengan filter.'
                : canManage
                  ? 'Belum ada pengiriman. Klik "Buat Pengiriman" untuk memulai.'
                  : 'Belum ada pengiriman untuk pesanan Anda.'}
            </p>
            {canManage && !search && !statusFilter && (
              <button className="sf-btn sf-btn-primary" onClick={() => setShowCreate(true)}>
                <Plus size={14} /> Buat Pengiriman Pertama
              </button>
            )}
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="sf-table">
              <thead>
                <tr>
                  <th>No. Pengiriman</th>
                  <th>No. PO</th>
                  {isAdmin && <th>Supplier</th>}
                  {isAdmin && <th>Restoran</th>}
                  {!isAdmin && <th>Supplier</th>}
                  <th>Tanggal Kirim</th>
                  <th>Kurir</th>
                  <th>Est. Tiba</th>
                  <th>Item</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {shipments.map((s) => {
                  const statusInfo = getShipmentStatusInfo(s.status);
                  const itemCount = s.items?.length ?? 0;
                  return (
                    <tr key={s.id}>
                      <td className="sf-mono" style={{ fontWeight: 600 }}>{s.shipment_number}</td>
                      <td className="sf-mono">{s.purchase_order_number || '—'}</td>
                      {isAdmin && <td>{s.supplier_name || '—'}</td>}
                      {isAdmin && <td>{s.restaurant_name || '—'}</td>}
                      {!isAdmin && <td>{s.supplier_name || '—'}</td>}
                      <td>{formatDateTime(s.shipping_date)}</td>
                      <td>{s.courier_name}</td>
                      <td>{s.estimated_arrival ? formatDate(s.estimated_arrival) : '—'}</td>
                      <td className="sf-text-right">{formatQuantity(itemCount)}</td>
                      <td>
                        <span className={`sf-badge sf-badge-${statusInfo.variant}`}>{statusInfo.label}</span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '0.25rem' }}>
                          <button
                            className="sf-btn sf-btn-ghost sf-btn-sm"
                            onClick={() => openDetail(s.id)}
                            title="Lihat detail"
                          >
                            <Eye size={13} />
                          </button>
                          {canManage && s.status === 'PREPARING' && (
                            <button
                              className="sf-btn sf-btn-primary sf-btn-sm"
                              onClick={() => handleDispatch(s.id)}
                              disabled={dispatching}
                              title="Berangkatkan"
                            >
                              <Truck size={13} />
                            </button>
                          )}
                          {canManage && s.status === 'IN_TRANSIT' && (
                            <button
                              className="sf-btn sf-btn-success sf-btn-sm"
                              onClick={() => handleArrive(s.id)}
                              disabled={arriving}
                              title="Tandai tiba"
                            >
                              <CheckCircle2 size={13} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {!loading && !error && lastPage > 1 && (
          <div className="sf-pagination">
            <span className="sf-pagination-info">
              Menampilkan {shipments.length} dari {total} pengiriman
            </span>
            <div className="sf-pagination-controls">
              <button
                className="sf-btn sf-btn-ghost sf-btn-sm"
                disabled={page <= 1}
                onClick={() => fetchShipments(page - 1)}
              >
                ‹ Sebelumnya
              </button>
              <span className="sf-pagination-page">Halaman {page} / {lastPage}</span>
              <button
                className="sf-btn sf-btn-ghost sf-btn-sm"
                disabled={page >= lastPage}
                onClick={() => fetchShipments(page + 1)}
              >
                Berikutnya ›
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Detail modal */}
      <ShipmentDetailModal
        shipment={selectedShipment}
        isOpen={!!selectedShipment}
        onClose={() => { setSelectedShipment(null); setActionError(null); }}
        canManage={canManage}
        onDispatch={handleDispatch}
        onArrive={handleArrive}
        dispatching={dispatching}
        arriving={arriving}
      />
    </div>
  );
}

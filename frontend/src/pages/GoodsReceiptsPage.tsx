import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Eye,
  Filter,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  Truck,
} from 'lucide-react';
import apiClient from '../lib/apiClient';
import { useAuth } from '../contexts/AuthContext';
import {
  formatCurrency,
  formatDate,
  getGoodsReceiptConditionInfo,
} from '../lib/formatters';
import type { GoodsReceipt, PendingShipment } from '../types/goodsReceipt';
import GoodsReceiptDetailModal from '../components/goodsReceipt/GoodsReceiptDetailModal';
import CreateGoodsReceiptForm from '../components/goodsReceipt/CreateGoodsReceiptForm';

interface PaginatedResponse<T> {
  data: T[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

export default function GoodsReceiptsPage() {
  const { user } = useAuth();
  const isRestaurant = user?.role === 'RESTAURANT';
  const isAdmin = user?.role === 'ADMIN';
  const canCreate = isRestaurant || isAdmin;

  // ── List state ────────────────────────────────────────────────────────────
  const [receipts, setReceipts] = useState<GoodsReceipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [conditionFilter, setConditionFilter] = useState('');

  // ── Pending arrived shipments count ───────────────────────────────────────
  const [pendingCount, setPendingCount] = useState(0);

  // ── UI state ──────────────────────────────────────────────────────────────
  const [showCreate, setShowCreate] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState<GoodsReceipt | null>(null);

  // ── Fetch receipts ────────────────────────────────────────────────────────
  const fetchReceipts = useCallback(
    async (p = 1) => {
      setLoading(true);
      setError(null);
      try {
        const params: Record<string, string | number> = { page: p, per_page: 15 };
        if (search) params.q = search;
        if (conditionFilter) params.condition = conditionFilter;

        const res = await apiClient.get<PaginatedResponse<GoodsReceipt>>('/goods-receipts', {
          params,
        });
        setReceipts(res.data.data ?? []);
        setPage(res.data.meta.current_page);
        setLastPage(res.data.meta.last_page);
        setTotal(res.data.meta.total);
      } catch {
        setError('Gagal memuat riwayat penerimaan barang. Silakan coba lagi.');
        setReceipts([]);
      } finally {
        setLoading(false);
      }
    },
    [search, conditionFilter]
  );

  // ── Fetch pending count for restaurant ───────────────────────────────────
  const checkPendingShipments = useCallback(async () => {
    if (!canCreate) return;
    try {
      const res = await apiClient.get<{ data: PendingShipment[] }>(
        '/goods-receipts/pending-shipments'
      );
      setPendingCount(res.data.data?.length ?? 0);
    } catch {
      // ignore
    }
  }, [canCreate]);

  useEffect(() => {
    fetchReceipts(1);
    checkPendingShipments();
  }, [fetchReceipts, checkPendingShipments]);

  return (
    <div>
      {/* Page Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          marginBottom: '1.5rem',
        }}
      >
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 700, margin: 0 }}>
            Penerimaan Barang (Goods Receipt)
          </h1>
          <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--sf-text-muted)' }}>
            {isRestaurant
              ? 'Pemeriksaan fisik barang datang, rekonsiliasi kuantitas baik/rusak, dan konfirmasi penerimaan'
              : 'Pemantauan rekonsiliasi penerimaan komoditas oleh restoran rekanan'}
          </p>
        </div>

        {canCreate && !showCreate && (
          <button
            className="sf-btn sf-btn-primary"
            onClick={() => setShowCreate(true)}
            id="btn-create-receipt"
          >
            <Plus size={16} /> Catat Penerimaan Barang
          </button>
        )}
      </div>

      {/* Banner Pending Arrived Shipments */}
      {canCreate && pendingCount > 0 && !showCreate && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.75rem',
            padding: '0.875rem 1.25rem',
            borderRadius: 'var(--sf-radius)',
            background: 'rgba(2, 136, 209, 0.08)',
            border: '1px solid rgba(2, 136, 209, 0.3)',
            marginBottom: '1.5rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
            <Truck size={20} style={{ color: 'var(--sf-info)' }} />
            <span style={{ fontSize: '0.875rem' }}>
              Terdapat <strong>{pendingCount} pengiriman tiba (ARRIVED)</strong> yang menunggu pemeriksaan dan pencatatan penerimaan fisik.
            </span>
          </div>
          <button
            className="sf-btn sf-btn-outline sf-btn-sm"
            onClick={() => setShowCreate(true)}
          >
            Periksa Sekarang
          </button>
        </div>
      )}

      {/* Mode Buat Penerimaan */}
      {showCreate ? (
        <CreateGoodsReceiptForm
          onSuccess={(newReceipt) => {
            setShowCreate(false);
            setSelectedReceipt(newReceipt);
            fetchReceipts(1);
            checkPendingShipments();
          }}
          onCancel={() => setShowCreate(false)}
        />
      ) : (
        <>
          {/* Filter Bar */}
          <div
            className="sf-card"
            style={{
              padding: '0.875rem 1rem',
              marginBottom: '1.25rem',
              display: 'flex',
              gap: '0.75rem',
              flexWrap: 'wrap',
              alignItems: 'center',
            }}
          >
            {/* Search */}
            <div style={{ position: 'relative', flex: '1 1 240px' }}>
              <Search
                size={15}
                style={{
                  position: 'absolute',
                  left: '0.625rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--sf-text-muted)',
                }}
              />
              <input
                type="text"
                className="sf-form-input"
                style={{ paddingLeft: '2rem' }}
                placeholder="Cari no. GR / PO / Pengiriman..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            {/* Filter Kondisi */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
              <Filter size={15} style={{ color: 'var(--sf-text-muted)' }} />
              <select
                className="sf-form-input"
                style={{ width: 'auto' }}
                value={conditionFilter}
                onChange={(e) => setConditionFilter(e.target.value)}
              >
                <option value="">Semua Kondisi</option>
                <option value="GOOD">Sesuai (Baik)</option>
                <option value="ISSUES_FOUND">Ada Kendala / Rusak</option>
              </select>
            </div>

            {/* Refresh button */}
            <button
              className="sf-btn sf-btn-ghost sf-btn-sm"
              onClick={() => {
                fetchReceipts(page);
                checkPendingShipments();
              }}
              title="Muat ulang"
              disabled={loading}
            >
              <RefreshCw size={15} className={loading ? 'sf-spin' : ''} />
            </button>

            <span
              style={{
                marginLeft: 'auto',
                fontSize: '0.8125rem',
                color: 'var(--sf-text-muted)',
              }}
            >
              Total: <strong>{total}</strong> penerimaan
            </span>
          </div>

          {/* Error Banner */}
          {error && (
            <div
              className="sf-alert sf-alert-danger"
              style={{
                marginBottom: '1rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
              }}
            >
              <AlertCircle size={16} /> {error}
            </div>
          )}

          {/* Table Container */}
          <div className="sf-card" style={{ padding: 0, overflow: 'hidden' }}>
            {loading ? (
              <div style={{ textAlign: 'center', padding: '3.5rem' }}>
                <div className="sf-loading-spinner" />
                <p style={{ marginTop: '0.75rem', color: 'var(--sf-text-muted)' }}>
                  Memuat riwayat penerimaan...
                </p>
              </div>
            ) : receipts.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '3.5rem 1rem' }}>
                <ReceiptText
                  size={42}
                  style={{ color: 'var(--sf-text-muted)', marginBottom: '0.75rem' }}
                />
                <h3 style={{ fontSize: '1.05rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                  Belum Ada Catatan Penerimaan Barang
                </h3>
                <p
                  style={{
                    color: 'var(--sf-text-muted)',
                    fontSize: '0.875rem',
                    maxWidth: '420px',
                    margin: '0 auto',
                  }}
                >
                  {search || conditionFilter
                    ? 'Tidak ada penerimaan yang cocok dengan filter pencarian Anda.'
                    : isRestaurant
                    ? 'Penerimaan barang akan tercatat di sini setelah Anda memeriksa kiriman yang tiba.'
                    : 'Penerimaan barang dari restoran akan muncul di sini setelah barang dikonfirmasi tiba.'}
                </p>
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table className="sf-table">
                  <thead>
                    <tr>
                      <th>No. Penerimaan (GR)</th>
                      <th>No. PO & Pengiriman</th>
                      {isRestaurant ? <th>Supplier</th> : <th>Restoran</th>}
                      <th>Tanggal Terima</th>
                      <th>Kondisi Fisik</th>
                      <th className="sf-text-right">Nilai Tagihan Bersih</th>
                      <th className="sf-text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {receipts.map((rcp) => {
                      const cond = getGoodsReceiptConditionInfo(rcp.overall_condition);

                      return (
                        <tr key={rcp.id}>
                          <td>
                            <strong className="sf-mono" style={{ color: 'var(--sf-primary)' }}>
                              {rcp.gr_number}
                            </strong>
                            <div style={{ fontSize: '0.72rem', color: 'var(--sf-text-muted)' }}>
                              Penerima: {rcp.received_by_user_name || '—'}
                            </div>
                          </td>

                          <td>
                            <div className="sf-mono" style={{ fontSize: '0.8125rem', fontWeight: 600 }}>
                              PO: {rcp.po_number || '—'}
                            </div>
                            <div
                              className="sf-mono"
                              style={{ fontSize: '0.75rem', color: 'var(--sf-text-muted)' }}
                            >
                              Kirim: {rcp.shipment_number || '—'}
                            </div>
                          </td>

                          <td>
                            <div style={{ fontWeight: 500 }}>
                              {isRestaurant ? rcp.supplier_name || '—' : rcp.restaurant_name || '—'}
                            </div>
                          </td>

                          <td style={{ fontSize: '0.8125rem' }}>{formatDate(rcp.received_date)}</td>

                          <td>
                            <span className={`sf-badge sf-badge-${cond.variant}`}>
                              {rcp.overall_condition === 'GOOD' ? (
                                <CheckCircle2 size={12} style={{ marginRight: '0.25rem' }} />
                              ) : (
                                <AlertTriangle size={12} style={{ marginRight: '0.25rem' }} />
                              )}
                              {cond.label}
                            </span>
                          </td>

                          <td className="sf-text-right sf-mono" style={{ fontWeight: 600 }}>
                            {formatCurrency(rcp.final_payable_amount)}
                          </td>

                          <td className="sf-text-center">
                            <button
                              className="sf-btn sf-btn-ghost sf-btn-sm"
                              onClick={() => setSelectedReceipt(rcp)}
                              title="Lihat Detail Penerimaan"
                            >
                              <Eye size={14} /> Detail
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination */}
            {lastPage > 1 && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '0.75rem 1rem',
                  borderTop: '1px solid var(--sf-border-subtle)',
                }}
              >
                <button
                  className="sf-btn sf-btn-secondary sf-btn-sm"
                  disabled={page <= 1}
                  onClick={() => fetchReceipts(page - 1)}
                >
                  Sebelumnya
                </button>
                <span style={{ fontSize: '0.8125rem', color: 'var(--sf-text-muted)' }}>
                  Halaman <strong>{page}</strong> dari <strong>{lastPage}</strong>
                </span>
                <button
                  className="sf-btn sf-btn-secondary sf-btn-sm"
                  disabled={page >= lastPage}
                  onClick={() => fetchReceipts(page + 1)}
                >
                  Selanjutnya
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {/* Detail Modal */}
      <GoodsReceiptDetailModal
        receipt={selectedReceipt}
        isOpen={Boolean(selectedReceipt)}
        onClose={() => setSelectedReceipt(null)}
      />
    </div>
  );
}

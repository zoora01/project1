import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Calendar,
  Clock,
  Eye,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  ShieldCheck,
  Store,
} from 'lucide-react';
import apiClient from '../lib/apiClient';
import { useAuth } from '../contexts/AuthContext';
import {
  formatCurrency,
  formatDate,
  getPaymentMethodLabel,
  getPaymentStatusInfo,
} from '../lib/formatters';
import type { Payment } from '../types/payment';
import PaymentDetailModal from '../components/payments/PaymentDetailModal';
import CreatePaymentForm from '../components/payments/CreatePaymentForm';
import Pagination from '../components/common/Pagination';

interface PaginatedResponse<T> {
  data: T[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

interface PartnerOption {
  id: number;
  name: string;
  code: string;
}

export default function PaymentsPage() {
  const { user } = useAuth();
  const isRestaurant = user?.role === 'RESTAURANT';
  const isAdmin = user?.role === 'ADMIN';
  const canCreate = isRestaurant || isAdmin;
  const canVerify = isAdmin;

  // ── List & Pagination State ────────────────────────────────────────────────
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [restaurantFilter, setRestaurantFilter] = useState<string>('');
  const [supplierFilter, setSupplierFilter] = useState<string>('');

  // Admin Partner Dropdown Options
  const [restaurants, setRestaurants] = useState<PartnerOption[]>([]);
  const [suppliers, setSuppliers] = useState<PartnerOption[]>([]);

  // ── Unpaid Orders (for restaurant / admin) ──────────────────────────────────
  const [unpaidCount, setUnpaidCount] = useState(0);

  // ── UI Modal State ────────────────────────────────────────────────────────
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedPayment, setSelectedPayment] = useState<Payment | null>(null);
  const [detailModalOpen, setDetailModalOpen] = useState(false);

  // ── Fetch Partner Options for Admin ───────────────────────────────────────
  useEffect(() => {
    if (!isAdmin) return;
    apiClient
      .get('/reports/partners')
      .then((res) => {
        if (res.data.success) {
          setRestaurants(res.data.data.restaurants || []);
          setSuppliers(res.data.data.suppliers || []);
        }
      })
      .catch(() => {
        // Silently ignore if not supported
      });
  }, [isAdmin]);

  // ── Fetch Payments ────────────────────────────────────────────────────────
  const fetchPayments = useCallback(
    async (p = 1) => {
      setLoading(true);
      setError(null);
      try {
        const params: Record<string, string | number> = {
          page: p,
          per_page: 15,
        };
        if (search.trim()) params.q = search.trim();
        if (statusFilter) params.status = statusFilter;
        if (isAdmin && restaurantFilter) params.restaurant_id = Number(restaurantFilter);
        if (isAdmin && supplierFilter) params.supplier_id = Number(supplierFilter);

        const res = await apiClient.get<PaginatedResponse<Payment>>('/payments', {
          params,
        });

        setPayments(res.data.data ?? []);
        setPage(res.data.meta.current_page);
        setLastPage(res.data.meta.last_page);
        setTotal(res.data.meta.total);
      } catch (err: unknown) {
        const errObj = err as { response?: { data?: { message?: string } } };
        setError(
          errObj.response?.data?.message || 'Gagal memuat daftar transaksi pembayaran.'
        );
      } finally {
        setLoading(false);
      }
    },
    [search, statusFilter, restaurantFilter, supplierFilter, isAdmin]
  );

  // ── Fetch Unpaid Orders (Restaurant / Admin only) ──────────────────────────
  const fetchUnpaidOrders = useCallback(async () => {
    if (!isRestaurant && !isAdmin) return;
    try {
      const res = await apiClient.get('/payments/unpaid-orders');
      if (res.data.success) {
        setUnpaidCount((res.data.data || []).length);
      }
    } catch {
      // Non-critical
    }
  }, [isRestaurant, isAdmin]);

  useEffect(() => {
    fetchPayments(1);
  }, [fetchPayments]);

  useEffect(() => {
    fetchUnpaidOrders();
  }, [fetchUnpaidOrders]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchPayments(1);
  };

  const handleResetFilters = () => {
    setSearch('');
    setStatusFilter('');
    setRestaurantFilter('');
    setSupplierFilter('');
    setTimeout(() => fetchPayments(1), 0);
  };

  // Count pending verification for supplier banner
  const pendingVerificationCount = payments.filter(
    (p) => p.status === 'PENDING_VERIFICATION'
  ).length;

  const handlePaymentCreated = (newPayment: Payment) => {
    setPayments((prev) => [newPayment, ...prev]);
    setTotal((t) => t + 1);
    fetchUnpaidOrders();
  };

  const handlePaymentVerified = (updated: Payment) => {
    setPayments((prev) =>
      prev.map((p) => (p.id === updated.id ? updated : p))
    );
    setSelectedPayment(updated);
    fetchUnpaidOrders();
  };

  const handlePaymentRejected = (updated: Payment) => {
    setPayments((prev) =>
      prev.map((p) => (p.id === updated.id ? updated : p))
    );
    setSelectedPayment(updated);
    fetchUnpaidOrders();
  };

  const openDetail = (payment: Payment) => {
    setSelectedPayment(payment);
    setDetailModalOpen(true);
  };

  const isFiltered = Boolean(search || statusFilter || restaurantFilter || supplierFilter);

  return (
    <div className="sf-page">
      {/* ── Page Header ──────────────────────────────────────────────────────── */}
      <div className="sf-page-header">
        <div>
          <h1 className="sf-page-title">Pembayaran</h1>
          <p className="sf-page-subtitle">
            {isRestaurant
              ? 'Catat pembayaran pesanan restoran ke supplier dengan bukti transfer privat'
              : 'Monitoring dan verifikasi transaksi pembayaran antar restoran dan supplier'}
          </p>
        </div>

        <div className="sf-page-header-actions">
          {canCreate && (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="sf-btn sf-btn-primary"
            >
              <Plus size={15} />
              <span>Ajukan Pembayaran</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => fetchPayments(page)}
            className="sf-btn sf-btn--secondary"
            disabled={loading}
            title="Muat ulang data"
          >
            <RefreshCw size={14} className={loading ? 'sf-btn-spinner' : ''} />
            <span>Segarkan</span>
          </button>
        </div>
      </div>

      {/* ── Status Banners ───────────────────────────────────────────────────── */}
      {/* Restaurant Unpaid Orders Banner */}
      {isRestaurant && unpaidCount > 0 && (
        <div
          className="sf-notice-card"
          style={{
            borderColor: '#bbf7d0',
            backgroundColor: '#f0fdf4',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
            <Receipt size={18} color="#15803d" style={{ marginTop: 2, flexShrink: 0 }} />
            <div>
              <div style={{ fontWeight: 600, color: '#14532d', fontSize: 13 }}>
                Ada {unpaidCount} Pesanan Selesai Diterima yang Belum Dilunasi
              </div>
              <p style={{ fontSize: 12, color: '#166534', margin: '2px 0 0' }}>
                Kuantitas barang telah direkonsiliasi. Anda dapat segera mengajukan pelunasan pembayaran ke supplier terkait.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="sf-btn sf-btn-primary sf-btn--sm"
          >
            Bayar Sekarang
          </button>
        </div>
      )}

      {/* Admin Pending Verification Alert */}
      {isAdmin && pendingVerificationCount > 0 && (
        <div
          className="sf-alert sf-alert-warning"
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Clock size={16} />
            <span>
              <strong>{pendingVerificationCount} Pembayaran</strong> sedang menunggu verifikasi mutasi rekening Anda.
            </span>
          </div>
        </div>
      )}

      {/* ── Summary Stats Cards ──────────────────────────────────────────────── */}
      <div className="sf-stats-grid sf-stats-grid--4">
        <div className="sf-stat-card">
          <div className="sf-stat-card__label">Total Transaksi</div>
          <div className="sf-stat-card__value">{total}</div>
          <div className="sf-stat-card__note">Semua riwayat pembayaran</div>
        </div>

        <div className="sf-stat-card sf-stat-card--alert-warning">
          <div className="sf-stat-card__label" style={{ color: '#b45309' }}>Menunggu Verifikasi</div>
          <div className="sf-stat-card__value" style={{ color: '#d97706' }}>
            {payments.filter((p) => p.status === 'PENDING_VERIFICATION').length}
          </div>
          <div className="sf-stat-card__note">Perlu konfirmasi mutasi</div>
        </div>

        <div className="sf-stat-card sf-stat-card--alert-success">
          <div className="sf-stat-card__label" style={{ color: '#15803d' }}>Lunas Terverifikasi</div>
          <div className="sf-stat-card__value" style={{ color: '#16a34a' }}>
            {payments.filter((p) => p.status === 'PAID').length}
          </div>
          <div className="sf-stat-card__note">Pembayaran sah &amp; diterima</div>
        </div>

        <div className="sf-stat-card sf-stat-card--alert-danger">
          <div className="sf-stat-card__label" style={{ color: '#b91c1c' }}>Ditolak</div>
          <div className="sf-stat-card__value" style={{ color: '#dc2626' }}>
            {payments.filter((p) => p.status === 'REJECTED').length}
          </div>
          <div className="sf-stat-card__note">Bukti tidak valid / ditolak</div>
        </div>
      </div>

      {/* ── Filters & Search ─────────────────────────────────────────────────── */}
      <div className="sf-table-card" style={{ padding: '12px 16px', backgroundColor: '#ffffff' }}>
        <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          {/* Search Box */}
          <div style={{ flex: '1 1 240px', position: 'relative' }}>
            <Search
              size={15}
              color="#94a3b8"
              style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
            />
            <input
              type="text"
              className="sf-form-input"
              style={{ paddingLeft: 32 }}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nomor pembayaran, no. PO, atau no. referensi transfer..."
            />
          </div>

          {/* Status Filter */}
          <div style={{ width: 180 }}>
            <select
              className="sf-form-select"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Semua Status</option>
              <option value="PENDING_VERIFICATION">Menunggu Verifikasi</option>
              <option value="PAID">Lunas (Terverifikasi)</option>
              <option value="REJECTED">Ditolak</option>
            </select>
          </div>

          {/* Admin Partner Filters */}
          {isAdmin && restaurants.length > 0 && (
            <div style={{ width: 180 }}>
              <select
                className="sf-form-select"
                value={restaurantFilter}
                onChange={(e) => {
                  setRestaurantFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">Semua Restoran</option>
                {restaurants.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {isAdmin && suppliers.length > 0 && (
            <div style={{ width: 180 }}>
              <select
                className="sf-form-select"
                value={supplierFilter}
                onChange={(e) => {
                  setSupplierFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">Semua Supplier</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button type="submit" className="sf-btn sf-btn-primary sf-btn--sm">
            <Search size={13} />
            <span>Cari</span>
          </button>

          {isFiltered && (
            <button
              type="button"
              className="sf-btn sf-btn--secondary sf-btn--sm"
              onClick={handleResetFilters}
            >
              Reset
            </button>
          )}
        </form>
      </div>

      {/* ── Payments Table ───────────────────────────────────────────────────── */}
      <div className="sf-table-card">
        {error ? (
          <div style={{ padding: 40, textAlign: 'center' }}>
            <AlertCircle size={28} color="#b91c1c" style={{ margin: '0 auto 8px' }} />
            <div style={{ fontWeight: 600, color: '#1e293b', marginBottom: 4 }}>Terjadi Kendala</div>
            <p style={{ fontSize: 13, color: '#64748b', margin: '0 0 16px' }}>{error}</p>
            <button
              type="button"
              onClick={() => fetchPayments(1)}
              className="sf-btn sf-btn-primary sf-btn--sm"
            >
              Coba Lagi
            </button>
          </div>
        ) : loading && payments.length === 0 ? (
          <div style={{ padding: 50, textAlign: 'center', color: '#64748b' }}>
            <div className="sf-loading-spinner" style={{ margin: '0 auto 12px' }} />
            <div style={{ fontSize: 13, fontWeight: 500 }}>Memuat data transaksi pembayaran...</div>
          </div>
        ) : payments.length === 0 ? (
          <div className="sf-empty-state">
            <Receipt size={36} className="sf-empty-state__icon" />
            <h3 className="sf-empty-state__title">Belum Ada Transaksi Pembayaran</h3>
            <p className="sf-empty-state__desc">
              {isFiltered
                ? 'Tidak ada transaksi pembayaran yang sesuai dengan kriteria filter Anda.'
                : 'Belum ada pembayaran yang diajukan untuk saat ini.'}
            </p>
            {canCreate && !isFiltered && (
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="sf-btn sf-btn-primary sf-btn--sm"
                style={{ marginTop: 14 }}
              >
                <Plus size={14} />
                Ajukan Pembayaran Pertama
              </button>
            )}
          </div>
        ) : (
          <div className="sf-table-wrapper">
            <table className="sf-table">
              <thead>
                <tr>
                  <th style={{ width: 160 }}>No. Pembayaran</th>
                  <th style={{ width: 140 }}>No. PO</th>
                  <th>{isRestaurant ? 'Supplier Penerima' : 'Restoran Pembayar'}</th>
                  <th style={{ width: 170 }}>Metode &amp; Tanggal</th>
                  <th style={{ width: 140, textAlign: 'right' }}>Nominal Bayar</th>
                  <th style={{ width: 150, textAlign: 'center' }}>Status</th>
                  <th style={{ width: 110, textAlign: 'center' }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => {
                  const statusInfo = getPaymentStatusInfo(payment.status);
                  const isPending = payment.status === 'PENDING_VERIFICATION';

                  return (
                    <tr
                      key={payment.id}
                      style={{ cursor: 'pointer' }}
                      onClick={() => openDetail(payment)}
                    >
                      <td>
                        <span className="sf-table-po-number">{payment.payment_number}</span>
                        {payment.reference_number && (
                          <div style={{ fontSize: 11, color: '#94a3b8', fontFamily: 'monospace', marginTop: 2 }}>
                            Ref: {payment.reference_number}
                          </div>
                        )}
                      </td>

                      <td>
                        <span className="sf-table-sku">
                          {payment.po_number || `PO #${payment.purchase_order_id}`}
                        </span>
                      </td>

                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, color: '#1e293b' }}>
                          {isRestaurant ? (
                            <>
                              <Building2 size={13} color="#64748b" style={{ flexShrink: 0 }} />
                              <span>{payment.supplier_name || 'Supplier'}</span>
                            </>
                          ) : (
                            <>
                              <Store size={13} color="#64748b" style={{ flexShrink: 0 }} />
                              <span>{payment.restaurant_name || 'Restoran'}</span>
                            </>
                          )}
                        </div>
                        {isAdmin && payment.restaurant_name && payment.supplier_name && (
                          <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                            Kepada: {payment.supplier_name}
                          </div>
                        )}
                      </td>

                      <td>
                        <div style={{ fontWeight: 500, color: '#1e293b' }}>
                          {getPaymentMethodLabel(payment.payment_method)}
                        </div>
                        <div style={{ fontSize: 11, color: '#64748b', display: 'flex', alignItems: 'center', gap: 4, marginTop: 2 }}>
                          <Calendar size={11} color="#94a3b8" />
                          <span>{formatDate(payment.payment_date)}</span>
                        </div>
                      </td>

                      <td style={{ textAlign: 'right' }}>
                        <span className="sf-table-amount" style={{ fontWeight: 700 }}>
                          {formatCurrency(payment.amount_paid)}
                        </span>
                      </td>

                      <td style={{ textAlign: 'center' }}>
                        <span className={`sf-badge sf-badge--${statusInfo.variant}`}>
                          {statusInfo.label}
                        </span>
                      </td>

                      <td
                        style={{ textAlign: 'center' }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {canVerify && isPending ? (
                          <button
                            type="button"
                            onClick={() => openDetail(payment)}
                            className="sf-btn sf-btn-success sf-btn-sm"
                            title="Tinjau & Verifikasi Pembayaran"
                          >
                            <ShieldCheck size={13} />
                            Verifikasi
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openDetail(payment)}
                            className="sf-btn sf-btn--secondary sf-btn--sm"
                            title="Lihat Detail Transaksi"
                          >
                            <Eye size={13} />
                            Detail
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* ── Pagination ───────────────────────────────────────────────────── */}
        <Pagination
          meta={{
            current_page: page,
            last_page: lastPage,
            per_page: 15,
            total: total,
          }}
          onPageChange={(p) => fetchPayments(p)}
          isLoading={loading}
        />
      </div>

      {/* ── Detail & Verification Modal ────────────────────────────────────── */}
      <PaymentDetailModal
        payment={selectedPayment}
        isOpen={detailModalOpen}
        onClose={() => {
          setDetailModalOpen(false);
          setSelectedPayment(null);
        }}
        canVerify={canVerify}
        onVerified={handlePaymentVerified}
        onRejected={handlePaymentRejected}
      />

      {/* ── Create Payment Modal ───────────────────────────────────────────── */}
      {canCreate && (
        <CreatePaymentForm
          isOpen={showCreateModal}
          onClose={() => setShowCreateModal(false)}
          onSuccess={handlePaymentCreated}
        />
      )}
    </div>
  );
}

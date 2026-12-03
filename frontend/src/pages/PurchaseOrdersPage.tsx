import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  CheckCircle2,
  CheckSquare,
  ClipboardList,
  Eye,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Store,
  ThumbsUp,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import apiClient from '../lib/apiClient';
import Pagination from '../components/common/Pagination';
import Modal from '../components/common/Modal';
import Button from '../components/common/Button';
import CreatePurchaseOrderView from '../components/orders/CreatePurchaseOrderView';
import PurchaseOrderDetailModal from '../components/orders/PurchaseOrderDetailModal';
import { replaceCartFromReorder } from '../lib/cartStorage';
import {
  formatCurrency,
  formatDate,
  getPOStatusInfo,
} from '../lib/formatters';
import type { PurchaseOrder } from '../types/order';
import type { PaginationMeta } from '../types/product';

export default function PurchaseOrdersPage() {
  const { user } = useAuth();
  const location = useLocation();

  const isRestaurant = user?.role === 'RESTAURANT';
  const isAdmin = user?.role === 'ADMIN';

  // Mode: 'list' or 'create' (create only for restaurant)
  const [viewMode, setViewMode] = useState<'list' | 'create'>('list');
  const [preselectedProduct, setPreselectedProduct] = useState<any>(null);

  // PO List state
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({
    current_page: 1,
    last_page: 1,
    per_page: 15,
    total: 0,
  });

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [selectedRestaurant, setSelectedRestaurant] = useState('');
  const [restaurantsList, setRestaurantsList] = useState<{ id: number; name: string }[]>([]);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  // Load restaurants list for admin filter
  useEffect(() => {
    if (isAdmin) {
      apiClient.get('/restaurants').then((res) => {
        setRestaurantsList(res.data.data || []);
      }).catch(() => {});
    }
  }, [isAdmin]);

  // Detail Modal state
  const [selectedOrder, setSelectedOrder] = useState<PurchaseOrder | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);

  // Tahap 7B: Reorder notice, Quick Confirm, Bulk Confirm, & Auto-Confirm Settings
  const [reorderWarning, setReorderWarning] = useState<string | null>(null);
  const [quickConfirmTarget, setQuickConfirmTarget] = useState<PurchaseOrder | null>(null);
  const [isQuickConfirming, setIsQuickConfirming] = useState(false);

  const [selectedOrderIds, setSelectedOrderIds] = useState<number[]>([]);
  const [showBulkConfirmModal, setShowBulkConfirmModal] = useState(false);
  const [isBulkConfirming, setIsBulkConfirming] = useState(false);
  const [bulkResult, setBulkResult] = useState<{
    confirmed: { id: number; po_number: string; restaurant_name?: string; total_amount: number }[];
    skipped: { id: number; po_number: string; reason: string }[];
  } | null>(null);

  const [showAutoConfirmModal, setShowAutoConfirmModal] = useState(false);
  const [autoConfirmRestaurants, setAutoConfirmRestaurants] = useState<
    { id: number; name: string; code: string; city?: string; auto_confirm_po: boolean }[]
  >([]);
  const [isLoadingAutoConfirm, setIsLoadingAutoConfirm] = useState(false);
  const [togglingRestaurantId, setTogglingRestaurantId] = useState<number | null>(null);

  // Check if routed with preselected product or openCart from catalog
  useEffect(() => {
    if (location.state && isRestaurant) {
      if ((location.state as any).preselectedProduct) {
        setPreselectedProduct((location.state as any).preselectedProduct);
        setViewMode('create');
      } else if ((location.state as any).openCart) {
        setViewMode('create');
      }
    }
  }, [location.state, isRestaurant]);

  useEffect(() => {
    if (viewMode === 'list') {
      fetchOrders(currentPage);
    }
  }, [currentPage, selectedStatus, selectedRestaurant, startDate, endDate, viewMode]);

  const fetchOrders = async (page = 1) => {
    try {
      setIsLoading(true);
      setErrorMessage(null);

      const params: Record<string, any> = {
        page,
        per_page: 15,
      };

      if (searchQuery.trim()) params.q = searchQuery.trim();
      if (selectedStatus) params.status = selectedStatus;
      if (selectedRestaurant) params.restaurant_id = selectedRestaurant;
      if (startDate) params.start_date = startDate;
      if (endDate) params.end_date = endDate;

      const res = await apiClient.get('/purchase-orders', { params });
      setOrders(res.data.data || []);
      setSelectedOrderIds([]);
      if (res.data.meta) {
        setMeta(res.data.meta);
      }
      window.dispatchEvent(new CustomEvent('sf-orders-updated', { detail: { pendingCount: res.data.meta?.pending_count } }));
    } catch (err: any) {
      setErrorMessage(err.response?.data?.message || 'Gagal memuat daftar Purchase Order.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCurrentPage(1);
    fetchOrders(1);
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedStatus('');
    setSelectedRestaurant('');
    setStartDate('');
    setEndDate('');
    setCurrentPage(1);
    setTimeout(() => fetchOrders(1), 0);
  };

  const handleOpenDetail = async (orderId: number) => {
    try {
      setIsLoadingDetail(true);
      setErrorMessage(null);
      const res = await apiClient.get(`/purchase-orders/${orderId}`);
      setSelectedOrder(res.data.data);
      setIsDetailModalOpen(true);
    } catch (err: any) {
      setErrorMessage(err.response?.data?.message || 'Gagal memuat detail Purchase Order.');
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const handleOrderCreated = (poNumber: string) => {
    setViewMode('list');
    setPreselectedProduct(null);
    setReorderWarning(null);
    setSuccessBanner(`Purchase Order ${poNumber} berhasil dibuat.`);
    setCurrentPage(1);
    fetchOrders(1);
  };

  const handleReorder = async (poId: number) => {
    try {
      setErrorMessage(null);
      setReorderWarning(null);
      const res = await apiClient.get(`/purchase-orders/${poId}/reorder`);
      const data = res.data.data;
      const items = data?.items || [];
      const unavailableCount = data?.unavailable_count || 0;
      const unavailableList = (data?.unavailable_items || []).map((u: any) => `${u.name} (${u.reason})`);

      if (unavailableCount > 0) {
        setReorderWarning(
          `${unavailableCount} item tidak tersedia dan dilewati: ${unavailableList.join(', ')}.`
        );
      }

      if (items.length === 0) {
        setErrorMessage('Semua produk pada pesanan ini sudah tidak tersedia atau stok habis.');
        setIsDetailModalOpen(false);
        return;
      }

      replaceCartFromReorder(items, user?.id);
      setIsDetailModalOpen(false);
      setPreselectedProduct(null);
      setViewMode('create');
    } catch (err: any) {
      setErrorMessage(err.response?.data?.message || 'Gagal menyiapkan pesan ulang.');
    }
  };

  const handleQuickConfirm = async () => {
    if (!quickConfirmTarget) return;
    try {
      setIsQuickConfirming(true);
      setErrorMessage(null);
      const res = await apiClient.post(`/purchase-orders/${quickConfirmTarget.id}/quick-confirm`);
      setSuccessBanner(res.data.message || `PO ${quickConfirmTarget.po_number} disetujui.`);
      setQuickConfirmTarget(null);
      fetchOrders(currentPage);
    } catch (err: any) {
      setErrorMessage(err.response?.data?.message || 'Gagal mengonfirmasi pesanan.');
      setQuickConfirmTarget(null);
    } finally {
      setIsQuickConfirming(false);
    }
  };

  const handleBulkConfirm = async () => {
    if (selectedOrderIds.length === 0) return;
    try {
      setIsBulkConfirming(true);
      setErrorMessage(null);
      const res = await apiClient.post('/purchase-orders/bulk-confirm', {
        ids: selectedOrderIds,
      });
      setBulkResult(res.data.data);
      setShowBulkConfirmModal(false);
      setSelectedOrderIds([]);
      fetchOrders(currentPage);
    } catch (err: any) {
      setErrorMessage(err.response?.data?.message || 'Gagal memproses konfirmasi massal.');
    } finally {
      setIsBulkConfirming(false);
    }
  };

  const openAutoConfirmModal = async () => {
    setShowAutoConfirmModal(true);
    setIsLoadingAutoConfirm(true);
    try {
      const res = await apiClient.get('/admin/restaurants');
      setAutoConfirmRestaurants(res.data.data || []);
    } catch (err: any) {
      setErrorMessage(err.response?.data?.message || 'Gagal memuat pengaturan restoran.');
    } finally {
      setIsLoadingAutoConfirm(false);
    }
  };

  const handleToggleAutoConfirm = async (restId: number, currentVal: boolean) => {
    try {
      setTogglingRestaurantId(restId);
      const res = await apiClient.patch(`/admin/restaurants/${restId}/auto-confirm`, {
        auto_confirm_po: !currentVal,
      });
      setAutoConfirmRestaurants((prev) =>
        prev.map((r) => (r.id === restId ? { ...r, auto_confirm_po: !currentVal } : r))
      );
      setSuccessBanner(res.data.message);
    } catch (err: any) {
      setErrorMessage(err.response?.data?.message || 'Gagal memperbarui pengaturan.');
    } finally {
      setTogglingRestaurantId(null);
    }
  };

  const submittedOrdersInPage = orders.filter((o) => o.status === 'SUBMITTED');
  const allSubmittedSelected =
    submittedOrdersInPage.length > 0 &&
    submittedOrdersInPage.every((o) => selectedOrderIds.includes(o.id));

  const toggleSelectAllSubmitted = () => {
    if (allSubmittedSelected) {
      setSelectedOrderIds([]);
    } else {
      setSelectedOrderIds(submittedOrdersInPage.map((o) => o.id));
    }
  };

  const toggleSelectOrder = (id: number) => {
    setSelectedOrderIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  if (viewMode === 'create' && isRestaurant) {
    return (
      <div>
        {reorderWarning && (
          <div
            className="sf-alert-card"
            style={{
              borderColor: '#fde68a',
              backgroundColor: '#fffbeb',
              margin: '16px 24px 0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertTriangle size={16} color="#b45309" />
              <span style={{ fontSize: 13, color: '#92400e', fontWeight: 500 }}>{reorderWarning}</span>
            </div>
            <button
              type="button"
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#92400e', fontSize: 12 }}
              onClick={() => setReorderWarning(null)}
            >
              Tutup
            </button>
          </div>
        )}
        <CreatePurchaseOrderView
          onBack={() => {
            setViewMode('list');
            setPreselectedProduct(null);
            setReorderWarning(null);
          }}
          onOrderCreated={handleOrderCreated}
          preselectedProduct={preselectedProduct}
        />
      </div>
    );
  }

  // Calculate table column count
  const colSpanCount = isAdmin ? 11 : 8;

  return (
    <div className="sf-page">
      {/* Header */}
      <div className="sf-page-header">
        <div>
          <h1 className="sf-title">
            Purchase Order (PO)
          </h1>
          <p className="sf-subtitle">
            {isRestaurant
              ? 'Kelola pesanan pembelian komoditas segar ke supplier dan pantau status pemesanan.'
              : 'Pantau riwayat dan status Purchase Order pengadaan komoditas seluruh platform.'}
          </p>
        </div>

        <div className="sf-page-header-actions">
          {isAdmin && (
            <button
              type="button"
              className="sf-btn sf-btn--secondary"
              onClick={openAutoConfirmModal}
              title="Atur konfirmasi otomatis per restoran"
            >
              <Settings size={14} />
              Konfirmasi Otomatis
            </button>
          )}
          {isRestaurant && (
            <button
              type="button"
              className="sf-btn sf-btn-primary"
              onClick={() => {
                setPreselectedProduct(null);
                setViewMode('create');
              }}
            >
              <Plus size={15} />
              Buat PO Baru
            </button>
          )}
          <button
            type="button"
            className="sf-btn sf-btn--secondary"
            onClick={() => fetchOrders(currentPage)}
            disabled={isLoading}
            title="Muat ulang data"
          >
            <RefreshCw size={14} className={isLoading ? 'sf-btn-spinner' : ''} />
            Segarkan
          </button>
        </div>
      </div>

      {/* Success Banner */}
      {successBanner && (
        <div
          className="sf-alert-card"
          style={{
            borderColor: '#bbf7d0',
            backgroundColor: '#f0fdf4',
            marginBottom: 16,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CheckCircle2 size={16} color="#15803d" />
            <div style={{ fontSize: 13, color: '#15803d' }}>{successBanner}</div>
          </div>
          <button
            type="button"
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#15803d', fontSize: 12 }}
            onClick={() => setSuccessBanner(null)}
          >
            Tutup
          </button>
        </div>
      )}

      {/* Error Alert */}
      {errorMessage && (
        <div className="sf-alert-card" style={{ borderColor: '#fecaca', backgroundColor: '#fef2f2', marginBottom: 16 }}>
          <AlertCircle size={16} color="#b91c1c" />
          <div style={{ fontSize: 13, color: '#b91c1c' }}>{errorMessage}</div>
        </div>
      )}

      {/* Filter Bar */}
      <div
        className="sf-table-card"
        style={{ padding: '14px 16px', marginBottom: 16, backgroundColor: '#ffffff' }}
      >
        <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          {/* Search Box */}
          <div style={{ flex: '1 1 260px', position: 'relative' }}>
            <Search
              size={15}
              color="#94a3b8"
              style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }}
            />
            <input
              type="text"
              className="sf-form-input"
              style={{ paddingLeft: 32 }}
              placeholder={
                isAdmin
                  ? 'Cari Nomor PO, nama restoran, catatan, atau komoditas...'
                  : 'Cari Nomor PO, catatan, atau komoditas...'
              }
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          {/* Status Filter */}
          <div style={{ width: 190 }}>
            <select
              className="sf-form-select"
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value);
                setCurrentPage(1);
              }}
            >
              <option value="">Semua Status PO</option>
              {isRestaurant && <option value="DRAFT">Draf (DRAFT)</option>}
              <option value="SUBMITTED">Menunggu Konfirmasi (SUBMITTED)</option>
              <option value="CONFIRMED">Dikonfirmasi (CONFIRMED)</option>
              <option value="PROCESSING">Diproses Gudang (PROCESSING)</option>
              <option value="SHIPPED">Dalam Pengiriman (SHIPPED)</option>
              <option value="RECEIVED">Diterima Restoran (RECEIVED)</option>
              <option value="COMPLETED">Selesai (COMPLETED)</option>
              <option value="CANCELLED">Dibatalkan (CANCELLED)</option>
              <option value="REJECTED">Ditolak (REJECTED)</option>
            </select>
          </div>

          {/* Restaurant Filter for Admin */}
          {isAdmin && (
            <div style={{ width: 190 }}>
              <select
                className="sf-form-select"
                value={selectedRestaurant}
                onChange={(e) => {
                  setSelectedRestaurant(e.target.value);
                  setCurrentPage(1);
                }}
              >
                <option value="">Semua Restoran</option>
                {restaurantsList.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Date Range Filters */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 12, color: '#64748b' }}>Dari:</span>
            <input
              type="date"
              className="sf-form-input"
              style={{ width: 135, fontSize: 12, padding: '4px 6px' }}
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setCurrentPage(1);
              }}
              title="Filter tanggal pesan mulai dari"
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 12, color: '#64748b' }}>Sampai:</span>
            <input
              type="date"
              className="sf-form-input"
              style={{ width: 135, fontSize: 12, padding: '4px 6px' }}
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setCurrentPage(1);
              }}
              title="Filter tanggal pesan sampai dengan"
            />
          </div>

          <button type="submit" className="sf-btn sf-btn-primary sf-btn--sm">
            <Search size={13} />
            Cari
          </button>

          {(searchQuery || selectedStatus || selectedRestaurant || startDate || endDate) && (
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

      {/* Bulk Selection Action Bar (Admin) */}
      {isAdmin && selectedOrderIds.length > 0 && (
        <div
          className="sf-alert-card"
          style={{
            borderColor: '#bae6fd',
            backgroundColor: '#f0f9ff',
            marginBottom: 14,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CheckSquare size={17} color="#0369a1" />
            <span style={{ fontSize: 13.5, color: '#0c4a6e', fontWeight: 600 }}>
              {selectedOrderIds.length} pesanan Menunggu Konfirmasi terpilih
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="sf-btn sf-btn--secondary sf-btn--sm"
              onClick={() => setSelectedOrderIds([])}
            >
              Batal Pilih
            </button>
            <button
              type="button"
              className="sf-btn sf-btn-primary sf-btn--sm"
              style={{ backgroundColor: '#15803d', borderColor: '#166534' }}
              onClick={() => setShowBulkConfirmModal(true)}
            >
              <ThumbsUp size={13} />
              Setujui Terpilih ({selectedOrderIds.length})
            </button>
          </div>
        </div>
      )}

      {/* Table Card */}
      <div className="sf-table-card">
        <div className="sf-table-wrapper">
          <table className="sf-table">
            <thead>
              <tr>
                {isAdmin && (
                  <th style={{ width: 38, textAlign: 'center' }}>
                    <input
                      type="checkbox"
                      checked={allSubmittedSelected}
                      onChange={toggleSelectAllSubmitted}
                      disabled={submittedOrdersInPage.length === 0}
                      title="Pilih semua pesanan menunggu konfirmasi"
                    />
                  </th>
                )}
                <th style={{ width: 140 }}>Nomor PO</th>
                {isAdmin && <th>Restoran Pemesan</th>}
                <th>Pemasok</th>
                <th style={{ width: 115 }}>Tanggal Pesan</th>
                <th style={{ width: 120 }}>Estimasi Kirim</th>
                <th style={{ width: 70, textAlign: 'center' }}>Item</th>
                <th style={{ textAlign: 'right', width: 130 }}>Total (Rp)</th>
                {isAdmin && <th style={{ width: 125, textAlign: 'center' }}>Ketersediaan</th>}
                <th style={{ width: 150, textAlign: 'center' }}>Status</th>
                <th style={{ width: isAdmin ? 210 : 185, textAlign: 'center' }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={colSpanCount} style={{ textAlign: 'center', padding: 40, color: '#64748b' }}>
                    <div className="sf-loading-spinner" style={{ margin: '0 auto 10px' }} />
                    Memuat daftar Purchase Order...
                  </td>
                </tr>
              ) : orders.length > 0 ? (
                orders.map((po) => {
                  const statusInfo = getPOStatusInfo(po.status);
                  const itemCount = po.items?.length || 0;
                  const needsAdminAction = isAdmin && po.status === 'SUBMITTED';
                  const isSelected = selectedOrderIds.includes(po.id);
                  const isSufficient = po.stock_availability === 'SUFFICIENT';
                  const availBadge =
                    po.stock_availability === 'SUFFICIENT'
                      ? { label: 'Stok Cukup', bg: '#dcfce7', color: '#166534' }
                      : po.stock_availability === 'PARTIAL'
                      ? { label: 'Stok Sebagian', bg: '#fef3c7', color: '#92400e' }
                      : { label: 'Stok Kurang', bg: '#fee2e2', color: '#991b1b' };

                  return (
                    <tr key={po.id} style={{ backgroundColor: needsAdminAction ? '#fffbeb' : undefined }}>
                      {isAdmin && (
                        <td style={{ textAlign: 'center' }}>
                          {needsAdminAction ? (
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectOrder(po.id)}
                            />
                          ) : null}
                        </td>
                      )}

                      <td>
                        <span className="sf-table-po-number">{po.po_number}</span>
                      </td>

                      {isAdmin && (
                        <td>
                          <div style={{ fontWeight: 600, color: '#1e293b', display: 'flex', alignItems: 'center', gap: 5 }}>
                            <Store size={13} color="#64748b" />
                            {po.restaurant_name || `Restoran #${po.restaurant_id}`}
                          </div>
                        </td>
                      )}

                      <td>
                        <div style={{ fontWeight: 600, color: '#1e293b', display: 'flex', alignItems: 'center', gap: 5 }}>
                          <Building2 size={13} color="#64748b" />
                          {po.supplier_name || `Supplier #${po.supplier_id}`}
                        </div>
                      </td>

                      <td style={{ color: '#475569' }}>
                        {formatDate(po.order_date)}
                      </td>
                      <td style={{ color: '#0369a1', fontWeight: 500 }}>
                        {formatDate(po.expected_delivery_date)}
                      </td>
                      <td style={{ textAlign: 'center', fontWeight: 600 }} className="sf-table-num">
                        {itemCount}
                      </td>
                      <td style={{ textAlign: 'right' }} className="sf-table-amount">
                        {formatCurrency(po.total_amount)}
                      </td>
                      {isAdmin && (
                        <td style={{ textAlign: 'center' }}>
                          {po.status === 'SUBMITTED' ? (
                            <span
                              style={{
                                display: 'inline-block',
                                padding: '2px 8px',
                                borderRadius: 999,
                                fontSize: 11.5,
                                fontWeight: 600,
                                backgroundColor: availBadge.bg,
                                color: availBadge.color,
                              }}
                            >
                              {availBadge.label}
                            </span>
                          ) : (
                            <span style={{ color: '#94a3b8' }}>—</span>
                          )}
                        </td>
                      )}
                      <td style={{ textAlign: 'center' }}>
                        <span className={`sf-badge sf-badge--${statusInfo.variant}`}>
                          {statusInfo.label}
                        </span>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <div style={{ display: 'inline-flex', gap: 5, flexWrap: 'wrap', justifyContent: 'center' }}>
                          {needsAdminAction && isSufficient && (
                            <button
                              type="button"
                              className="sf-btn sf-btn-primary sf-btn--sm"
                              style={{
                                padding: '4px 8px',
                                fontSize: 11.5,
                                backgroundColor: '#15803d',
                                borderColor: '#166534',
                              }}
                              onClick={() => setQuickConfirmTarget(po)}
                              title="Setujui sesuai permintaan tanpa buka detail"
                            >
                              <ThumbsUp size={12} />
                              Setujui Sesuai Permintaan
                            </button>
                          )}
                          <Button
                            variant={needsAdminAction && !isSufficient ? 'primary' : 'secondary'}
                            size="sm"
                            icon={<Eye size={13} />}
                            onClick={() => handleOpenDetail(po.id)}
                            disabled={isLoadingDetail}
                            title={needsAdminAction ? 'Tinjau & Konfirmasi PO' : 'Lihat Detail PO'}
                          >
                            {needsAdminAction ? 'Tinjau' : 'Detail'}
                          </Button>
                          {isRestaurant && (
                            <Button
                              variant="secondary"
                              size="sm"
                              icon={<RefreshCw size={12} />}
                              onClick={() => handleReorder(po.id)}
                              title="Isi keranjang dari pesanan ini dengan harga terbaru"
                            >
                              Pesan Ulang
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={colSpanCount}>
                    <div className="sf-empty-state">
                      <ClipboardList size={36} className="sf-empty-state__icon" />
                      <div className="sf-empty-state__title">
                        Belum Ada Purchase Order
                      </div>
                      <div className="sf-empty-state__desc">
                        {isRestaurant
                          ? 'Anda belum membuat pesanan pembelian. Klik tombol "Buat PO Baru" untuk memesan komoditas dari katalog supplier.'
                          : 'Tidak ada data Purchase Order yang cocok dengan filter yang dipilih.'}
                      </div>
                      {isRestaurant && (
                        <button
                          type="button"
                          className="sf-btn sf-btn-primary sf-btn--sm"
                          style={{ marginTop: 14 }}
                          onClick={() => setViewMode('create')}
                        >
                          <Plus size={14} />
                          Buat PO Baru
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {meta.last_page > 1 && (
          <div style={{ padding: '12px 16px', borderTop: '1px solid #e2e8f0' }}>
            <Pagination
              meta={meta}
              onPageChange={(page) => setCurrentPage(page)}
              isLoading={isLoading}
            />
          </div>
        )}
      </div>

      {/* Detail Modal */}
      <PurchaseOrderDetailModal
        order={selectedOrder}
        isOpen={isDetailModalOpen}
        onClose={() => {
          setIsDetailModalOpen(false);
          setSelectedOrder(null);
        }}
        onOrderUpdated={() => {
          fetchOrders(currentPage);
          if (selectedOrder) {
            handleOpenDetail(selectedOrder.id);
          }
        }}
        onReorder={handleReorder}
        userRole={user?.role}
      />

      {/* Quick Confirm Dialog (Tahap 7B) */}
      <Modal
        isOpen={Boolean(quickConfirmTarget)}
        onClose={() => !isQuickConfirming && setQuickConfirmTarget(null)}
        title="Konfirmasi Pesanan Sesuai Permintaan"
        size="default"
        footer={
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="sf-btn sf-btn--secondary"
              onClick={() => setQuickConfirmTarget(null)}
              disabled={isQuickConfirming}
            >
              Batal
            </button>
            <button
              type="button"
              className="sf-btn sf-btn-primary"
              style={{ backgroundColor: '#15803d', borderColor: '#166534' }}
              onClick={handleQuickConfirm}
              disabled={isQuickConfirming}
            >
              {isQuickConfirming ? 'Menyetujui...' : 'Ya, Setujui Pesanan'}
            </button>
          </div>
        }
      >
        {quickConfirmTarget && (
          <div style={{ fontSize: 13.5, color: '#334155', lineHeight: 1.55 }}>
            <p style={{ marginTop: 0 }}>
              Anda akan menyetujui pesanan berikut sesuai kuantitas yang diminta restoran dan memotong stok gudang secara otomatis:
            </p>
            <div className="sf-calc-box" style={{ padding: 12 }}>
              <div className="sf-calc-row">
                <span className="sf-calc-label">Nomor PO</span>
                <span className="sf-calc-val">{quickConfirmTarget.po_number}</span>
              </div>
              <div className="sf-calc-row">
                <span className="sf-calc-label">Restoran</span>
                <span className="sf-calc-val">{quickConfirmTarget.restaurant_name}</span>
              </div>
              <div className="sf-calc-row">
                <span className="sf-calc-label">Jumlah Item</span>
                <span className="sf-calc-val">{quickConfirmTarget.items?.length || 0} item</span>
              </div>
              <div className="sf-calc-row">
                <span className="sf-calc-label">Total Konfirmasi</span>
                <span className="sf-calc-val" style={{ color: '#15803d', fontWeight: 700 }}>
                  {formatCurrency(quickConfirmTarget.total_amount)}
                </span>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Bulk Confirm Preview Modal (Tahap 7B) */}
      <Modal
        isOpen={showBulkConfirmModal}
        onClose={() => !isBulkConfirming && setShowBulkConfirmModal(false)}
        title={`Konfirmasi Massal (${selectedOrderIds.length} Pesanan)`}
        size="default"
        footer={
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="sf-btn sf-btn--secondary"
              onClick={() => setShowBulkConfirmModal(false)}
              disabled={isBulkConfirming}
            >
              Batal
            </button>
            <button
              type="button"
              className="sf-btn sf-btn-primary"
              style={{ backgroundColor: '#15803d', borderColor: '#166534' }}
              onClick={handleBulkConfirm}
              disabled={isBulkConfirming}
            >
              {isBulkConfirming ? 'Memproses...' : `Setujui ${selectedOrderIds.length} Pesanan`}
            </button>
          </div>
        }
      >
        <div style={{ fontSize: 13, color: '#334155' }}>
          <p style={{ marginTop: 0 }}>
            Pesanan akan diproses berurutan dari <strong>terlama ke terbaru</strong>. Pesanan yang stoknya tidak cukup penuh akan dilewati untuk ditinjau manual.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 320, overflowY: 'auto' }}>
            {orders
              .filter((o) => selectedOrderIds.includes(o.id))
              .sort((a, b) => a.id - b.id)
              .map((po) => (
                <div
                  key={po.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '8px 10px',
                    borderRadius: 6,
                    border: '1px solid var(--sf-border)',
                    backgroundColor: '#f8fafc',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, color: '#0f172a' }}>{po.po_number}</div>
                    <div style={{ fontSize: 12, color: '#64748b' }}>
                      {po.restaurant_name} • {po.items?.length || 0} item • {formatCurrency(po.total_amount)}
                    </div>
                  </div>
                  <span
                    style={{
                      fontSize: 11.5,
                      fontWeight: 600,
                      padding: '2px 8px',
                      borderRadius: 999,
                      backgroundColor: po.stock_availability === 'SUFFICIENT' ? '#dcfce7' : '#fef3c7',
                      color: po.stock_availability === 'SUFFICIENT' ? '#166534' : '#92400e',
                    }}
                  >
                    {po.stock_availability === 'SUFFICIENT'
                      ? 'Siap Disetujui'
                      : 'Potensi Tinjau Manual'}
                  </span>
                </div>
              ))}
          </div>
        </div>
      </Modal>

      {/* Bulk Confirm Result Modal (Tahap 7B) */}
      <Modal
        isOpen={Boolean(bulkResult)}
        onClose={() => setBulkResult(null)}
        title="Hasil Konfirmasi Massal"
        size="default"
        footer={
          <button
            type="button"
            className="sf-btn sf-btn-primary"
            onClick={() => setBulkResult(null)}
          >
            Tutup
          </button>
        }
      >
        {bulkResult && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
            <div style={{ padding: '10px 12px', backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 6 }}>
              <div style={{ fontWeight: 700, color: '#166534', marginBottom: 4 }}>
                Berhasil Disetujui ({bulkResult.confirmed.length})
              </div>
              {bulkResult.confirmed.length === 0 ? (
                <div style={{ color: '#64748b' }}>Tidak ada pesanan yang disetujui.</div>
              ) : (
                <ul style={{ margin: 0, paddingLeft: 18, color: '#14532d' }}>
                  {bulkResult.confirmed.map((c) => (
                    <li key={c.id}>
                      <strong>{c.po_number}</strong> ({c.restaurant_name}) — {formatCurrency(c.total_amount)}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {bulkResult.skipped.length > 0 && (
              <div style={{ padding: '10px 12px', backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: 6 }}>
                <div style={{ fontWeight: 700, color: '#92400e', marginBottom: 4 }}>
                  Dilewati / Perlu Ditinjau Manual ({bulkResult.skipped.length})
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, color: '#78350f' }}>
                  {bulkResult.skipped.map((s) => (
                    <li key={s.id}>
                      <strong>{s.po_number}</strong>: {s.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Auto-Confirm Settings Modal per Restoran (Bagian 3) */}
      <Modal
        isOpen={showAutoConfirmModal}
        onClose={() => setShowAutoConfirmModal(false)}
        title="Pengaturan Konfirmasi Otomatis per Restoran"
        size="default"
        footer={
          <button
            type="button"
            className="sf-btn sf-btn--secondary"
            onClick={() => setShowAutoConfirmModal(false)}
          >
            Tutup
          </button>
        }
      >
        <div style={{ fontSize: 13, color: '#475569', marginBottom: 12 }}>
          Jika diaktifkan, pesanan baru dari restoran tersebut akan otomatis dikonfirmasi oleh sistem <strong>hanya jika seluruh stok item mencukupi penuh</strong>. Jika stok kurang, pesanan tetap berstatus <em>Menunggu Konfirmasi</em> untuk ditinjau manual.
        </div>
        {isLoadingAutoConfirm ? (
          <div style={{ textAlign: 'center', padding: 24, color: '#64748b' }}>Memuat daftar restoran...</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {autoConfirmRestaurants.map((rest) => (
              <div
                key={rest.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 12px',
                  border: '1px solid var(--sf-border)',
                  borderRadius: 8,
                  backgroundColor: '#f8fafc',
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, color: '#0f172a' }}>{rest.name}</div>
                  <div style={{ fontSize: 12, color: '#64748b' }}>
                    {rest.code} {rest.city ? `• ${rest.city}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={togglingRestaurantId === rest.id}
                  onClick={() => handleToggleAutoConfirm(rest.id, rest.auto_confirm_po)}
                  className={`sf-btn sf-btn--sm ${rest.auto_confirm_po ? 'sf-btn-primary' : 'sf-btn--secondary'}`}
                  style={{
                    minWidth: 100,
                    backgroundColor: rest.auto_confirm_po ? '#15803d' : undefined,
                    borderColor: rest.auto_confirm_po ? '#166534' : undefined,
                  }}
                >
                  {rest.auto_confirm_po ? 'Aktif' : 'Nonaktif'}
                </button>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}

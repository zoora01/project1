import { useEffect, useState, useMemo } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  History,
  Package,
  RefreshCw,
  Search,
  Sliders,
  Warehouse,
} from 'lucide-react';
import Pagination from '../common/Pagination';
import CommodityImage from '../catalog/CommodityImage';
import InventoryLogsModal from '../products/InventoryLogsModal';
import UpdateStockModal from '../products/UpdateStockModal';
import apiClient from '../../lib/apiClient';
import {
  formatCurrency,
  formatQuantity,
  getStockStatusInfo,
} from '../../lib/formatters';
import type { Category, PaginationMeta, SupplierProduct } from '../../types/product';

interface PartnerSupplier {
  id: number;
  name: string;
  code: string;
}

export default function AdminInventoryView() {
  const [products, setProducts] = useState<SupplierProduct[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [suppliers, setSuppliers] = useState<PartnerSupplier[]>([]);

  const [meta, setMeta] = useState<PaginationMeta>({
    current_page: 1,
    last_page: 1,
    per_page: 15,
    total: 0,
  });

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSupplier, setSelectedSupplier] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedStockStatus, setSelectedStockStatus] = useState('');
  const [selectedActiveStatus, setSelectedActiveStatus] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  // Modals state
  const [selectedProduct, setSelectedProduct] = useState<SupplierProduct | null>(null);
  const [isLogsModalOpen, setIsLogsModalOpen] = useState(false);
  const [isStockModalOpen, setIsStockModalOpen] = useState(false);

  useEffect(() => {
    fetchFilterOptions();
  }, []);

  useEffect(() => {
    fetchInventory(currentPage);
  }, [currentPage, selectedSupplier, selectedCategory, selectedStockStatus, selectedActiveStatus]);

  const fetchFilterOptions = async () => {
    try {
      const [catRes, partnersRes] = await Promise.allSettled([
        apiClient.get('/catalog/categories'),
        apiClient.get('/reports/partners'),
      ]);

      if (catRes.status === 'fulfilled') {
        setCategories(catRes.value.data.data || []);
      }

      if (partnersRes.status === 'fulfilled' && partnersRes.value.data.success) {
        setSuppliers(partnersRes.value.data.data.suppliers || []);
      }
    } catch {
      // Non-critical background fetch failure
    }
  };

  const fetchInventory = async (page = 1) => {
    try {
      setIsLoading(true);
      setErrorMessage(null);

      const params: Record<string, any> = {
        page,
        per_page: 15,
      };

      if (searchQuery.trim()) params.q = searchQuery.trim();
      if (selectedSupplier) params.supplier_id = selectedSupplier;
      if (selectedCategory) params.category_id = selectedCategory;
      if (selectedStockStatus) params.stock_status = selectedStockStatus;
      if (selectedActiveStatus !== '') params.is_active = selectedActiveStatus;

      const res = await apiClient.get('/admin/catalog-products', { params });
      setProducts(res.data.data || []);
      if (res.data.meta) {
        setMeta(res.data.meta);
      }
    } catch (err: any) {
      setErrorMessage(
        err.response?.data?.message || 'Gagal memuat data inventori komoditas platform.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCurrentPage(1);
    fetchInventory(1);
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedSupplier('');
    setSelectedCategory('');
    setSelectedStockStatus('');
    setSelectedActiveStatus('');
    setCurrentPage(1);
  };

  // KPI Calculations from current page data & meta
  const kpiStats = useMemo(() => {
    const totalPhysical = products.reduce((acc, p) => acc + (p.physical_stock || 0), 0);
    const totalReserved = products.reduce((acc, p) => acc + (p.reserved_stock || 0), 0);
    const totalAvailable = products.reduce((acc, p) => acc + (p.available_stock || 0), 0);
    const lowStockCount = products.filter(
      (p) => p.stock_status === 'LOW_STOCK' || p.stock_status === 'OUT_OF_STOCK'
    ).length;

    return {
      totalPhysical,
      totalReserved,
      totalAvailable,
      lowStockCount,
    };
  }, [products]);

  return (
    <div className="sf-page">
      {/* ── Page Header ────────────────────────────────────────── */}
      <div className="sf-page-header">
        <div>
          <h1 className="sf-page-title">Manajemen Inventori & Stok Platform</h1>
          <p className="sf-page-subtitle">
            Monitoring stok fisik komoditas pangan, alokasi pesanan berjalan, dan ketersediaan stok seluruh mitra pemasok platform.
          </p>
        </div>

        <div className="sf-page-header-actions">
          <button
            type="button"
            className="sf-btn sf-btn--secondary"
            onClick={() => fetchInventory(currentPage)}
            disabled={isLoading}
            title="Muat ulang data stok"
          >
            <RefreshCw size={15} className={isLoading ? 'sf-btn-spinner' : ''} />
            <span>Segarkan</span>
          </button>
        </div>
      </div>

      {/* ── Summary KPI Cards ─────────────────────────────────── */}
      <div className="sf-stats-grid" style={{ marginBottom: 20 }}>
        <div className="sf-stat-card">
          <div className="sf-stat-card__icon" style={{ backgroundColor: '#eff6ff', color: '#1d4ed8' }}>
            <Warehouse size={20} />
          </div>
          <div>
            <div className="sf-stat-card__label">Total Komoditas SKU</div>
            <div className="sf-stat-card__value">{meta.total}</div>
          </div>
        </div>

        <div className="sf-stat-card">
          <div className="sf-stat-card__icon" style={{ backgroundColor: '#f0fdf4', color: '#15803d' }}>
            <CheckCircle2 size={20} />
          </div>
          <div>
            <div className="sf-stat-card__label">Total Stok Tersedia</div>
            <div className="sf-stat-card__value">{formatQuantity(kpiStats.totalAvailable)}</div>
          </div>
        </div>

        <div className="sf-stat-card">
          <div className="sf-stat-card__icon" style={{ backgroundColor: '#fef3c7', color: '#b45309' }}>
            <Package size={20} />
          </div>
          <div>
            <div className="sf-stat-card__label">Stok Dipesan (Hold/Reserved)</div>
            <div className="sf-stat-card__value">{formatQuantity(kpiStats.totalReserved)}</div>
          </div>
        </div>

        <div className="sf-stat-card">
          <div className="sf-stat-card__icon" style={{ backgroundColor: '#fef2f2', color: '#b91c1c' }}>
            <AlertTriangle size={20} />
          </div>
          <div>
            <div className="sf-stat-card__label">Stok Kritis / Menipis</div>
            <div className="sf-stat-card__value" style={{ color: kpiStats.lowStockCount > 0 ? '#b91c1c' : 'inherit' }}>
              {kpiStats.lowStockCount}
            </div>
          </div>
        </div>
      </div>

      {/* ── Error Notification ─────────────────────────────────── */}
      {errorMessage && (
        <div className="sf-alert-card sf-alert-card--error" role="alert" style={{ marginBottom: 16 }}>
          <div className="sf-alert-card__content">
            <div className="sf-alert-card__title">Terjadi Kesalahan</div>
            <div className="sf-alert-card__message">{errorMessage}</div>
          </div>
        </div>
      )}

      {/* ── Filter Toolbar ─────────────────────────────────────── */}
      <div className="sf-toolbar" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div className="sf-toolbar-left" style={{ flexWrap: 'wrap', gap: 10 }}>
          {/* Search Box */}
          <form onSubmit={handleSearchSubmit} className="sf-search-box" style={{ minWidth: 260 }}>
            <Search size={16} className="sf-search-icon" />
            <input
              type="text"
              className="sf-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari SKU atau nama komoditas..."
            />
          </form>

          {/* Supplier Filter */}
          <select
            className="sf-select"
            value={selectedSupplier}
            onChange={(e) => {
              setSelectedSupplier(e.target.value);
              setCurrentPage(1);
            }}
            title="Filter Mitra Supplier"
          >
            <option value="">Semua Supplier</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          {/* Category Filter */}
          <select
            className="sf-select"
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              setCurrentPage(1);
            }}
            title="Filter Kategori Komoditas"
          >
            <option value="">Semua Kategori</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          {/* Stock Status Filter */}
          <select
            className="sf-select"
            value={selectedStockStatus}
            onChange={(e) => {
              setSelectedStockStatus(e.target.value);
              setCurrentPage(1);
            }}
            title="Filter Status Stok"
          >
            <option value="">Semua Status Stok</option>
            <option value="IN_STOCK">Tersedia (Aman)</option>
            <option value="LOW_STOCK">Stok Menipis (Di Bawah Min)</option>
            <option value="OUT_OF_STOCK">Habis Stok (Nol)</option>
          </select>

          {/* Active Status Filter */}
          <select
            className="sf-select"
            value={selectedActiveStatus}
            onChange={(e) => {
              setSelectedActiveStatus(e.target.value);
              setCurrentPage(1);
            }}
            title="Filter Status Aktif Produk"
          >
            <option value="">Semua Status Produk</option>
            <option value="1">Aktif</option>
            <option value="0">Nonaktif</option>
          </select>
        </div>

        <div className="sf-toolbar-right">
          <button
            type="button"
            className="sf-btn sf-btn--secondary sf-btn--sm"
            onClick={handleResetFilters}
          >
            Reset Filter
          </button>
        </div>
      </div>

      {/* ── Inventory Data Table ───────────────────────────────── */}
      <div className="sf-table-card">
        {isLoading ? (
          <div style={{ padding: '48px 0', textAlign: 'center' }}>
            <div className="sf-loading-spinner" style={{ margin: '0 auto 12px' }} />
            <span style={{ fontSize: '13px', color: 'var(--sf-text-muted)' }}>
              Memuat data inventori komoditas dari database...
            </span>
          </div>
        ) : products.length === 0 ? (
          <div className="sf-empty-state-card" style={{ border: 'none', padding: '48px 24px' }}>
            <div className="sf-empty-state__title">Tidak ada data stok ditemukan</div>
            <p className="sf-empty-state__desc">
              Tidak ada produk pasokan yang sesuai dengan kata kunci atau filter pencarian yang diterapkan.
            </p>
          </div>
        ) : (
          <>
            <div className="sf-table-wrapper">
              <table className="sf-table">
                <thead>
                  <tr>
                    <th style={{ width: 72, textAlign: 'center' }}>Foto</th>
                    <th style={{ width: 100 }}>SKU</th>
                    <th>Nama Komoditas</th>
                    <th>Kategori</th>
                    <th>Supplier</th>
                    <th style={{ textAlign: 'right' }}>Harga Satuan</th>
                    <th style={{ textAlign: 'right' }}>Stok Fisik</th>
                    <th style={{ textAlign: 'right' }}>Stok Dipesan</th>
                    <th style={{ textAlign: 'right' }}>Stok Tersedia</th>
                    <th style={{ textAlign: 'right' }}>Min. Stok</th>
                    <th style={{ textAlign: 'center' }}>Status Stok</th>
                    <th style={{ textAlign: 'center' }}>Status</th>
                    <th style={{ textAlign: 'center', width: 150 }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((item) => {
                    const statusInfo = getStockStatusInfo(item.stock_status);
                    const isOutOfStock = item.available_stock <= 0;
                    const isLowStock = !isOutOfStock && item.available_stock <= item.minimum_stock;

                    return (
                      <tr key={item.id}>
                        {/* Foto Thumbnail */}
                        <td style={{ textAlign: 'center', padding: '6px 8px' }}>
                          <CommodityImage
                            src={item.image_url}
                            alt={item.name}
                            categorySlug={item.category_slug}
                            categoryName={item.category_name}
                            size={54}
                          />
                        </td>

                        {/* SKU */}
                        <td className="sf-table-sku" style={{ fontFamily: 'monospace', fontWeight: 600 }}>
                          {item.sku}
                        </td>

                        {/* Product Name & Description */}
                        <td>
                          <div style={{ fontWeight: 600, color: 'var(--sf-text-primary)' }}>
                            {item.name}
                          </div>
                          {item.description && (
                            <div
                              style={{
                                fontSize: '11px',
                                color: 'var(--sf-text-muted)',
                                maxWidth: '220px',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                              title={item.description}
                            >
                              {item.description}
                            </div>
                          )}
                        </td>

                        {/* Category */}
                        <td style={{ color: 'var(--sf-text-secondary)', fontSize: '12.5px' }}>
                          {item.category_name || '—'}
                        </td>

                        {/* Supplier */}
                        <td>
                          <div style={{ fontWeight: 500, fontSize: '12.5px' }}>
                            {item.supplier_name || '—'}
                          </div>
                        </td>

                        {/* Unit Price */}
                        <td className="sf-table-amount" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          {formatCurrency(item.unit_price)}
                        </td>

                        {/* Physical Stock */}
                        <td className="sf-table-num" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <span style={{ fontWeight: 600 }}>{formatQuantity(item.physical_stock)}</span>{' '}
                          <span style={{ fontSize: '11px', color: 'var(--sf-text-muted)' }}>
                            {item.unit}
                          </span>
                        </td>

                        {/* Reserved Stock (Hold) */}
                        <td
                          className="sf-table-num"
                          style={{
                            textAlign: 'right',
                            whiteSpace: 'nowrap',
                            color: item.reserved_stock > 0 ? '#b45309' : 'inherit',
                            fontWeight: item.reserved_stock > 0 ? 600 : 'normal',
                          }}
                        >
                          {formatQuantity(item.reserved_stock)}{' '}
                          <span style={{ fontSize: '11px', color: 'var(--sf-text-muted)' }}>
                            {item.unit}
                          </span>
                        </td>

                        {/* Available Stock */}
                        <td
                          className="sf-table-num"
                          style={{
                            textAlign: 'right',
                            whiteSpace: 'nowrap',
                            fontWeight: 700,
                            color: isOutOfStock
                              ? 'var(--sf-error-text)'
                              : isLowStock
                              ? 'var(--sf-warning-text)'
                              : 'var(--sf-text-primary)',
                          }}
                        >
                          {formatQuantity(item.available_stock)}{' '}
                          <span style={{ fontSize: '11px', color: 'var(--sf-text-muted)' }}>
                            {item.unit}
                          </span>
                        </td>

                        {/* Minimum Stock */}
                        <td
                          className="sf-table-num"
                          style={{ textAlign: 'right', color: 'var(--sf-text-muted)', whiteSpace: 'nowrap' }}
                        >
                          {formatQuantity(item.minimum_stock)}{' '}
                          <span style={{ fontSize: '11px' }}>{item.unit}</span>
                        </td>

                        {/* Stock Status Badge */}
                        <td style={{ textAlign: 'center' }}>
                          <span className={`sf-badge sf-badge--${statusInfo.variant}`}>
                            {statusInfo.label}
                          </span>
                        </td>

                        {/* Active Status Badge */}
                        <td style={{ textAlign: 'center' }}>
                          <span
                            className={`sf-badge ${
                              item.is_active ? 'sf-badge--active' : 'sf-badge--inactive'
                            }`}
                          >
                            {item.is_active ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </td>

                        {/* Action Buttons */}
                        <td style={{ textAlign: 'center' }}>
                          <div className="sf-btn-group" style={{ justifyContent: 'center' }}>
                            <button
                              type="button"
                              className="sf-btn sf-btn--secondary sf-btn--sm"
                              onClick={() => {
                                setSelectedProduct(item);
                                setIsLogsModalOpen(true);
                              }}
                              title="Lihat Riwayat Mutasi Stok"
                            >
                              <History size={13} />
                              <span>Log</span>
                            </button>

                            <button
                              type="button"
                              className="sf-btn sf-btn--secondary sf-btn--sm"
                              onClick={() => {
                                setSelectedProduct(item);
                                setIsStockModalOpen(true);
                              }}
                              title="Sesuaikan Stok Fisik Gudang"
                            >
                              <Sliders size={13} />
                              <span>Stok</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {meta.last_page > 1 && (
              <div style={{ padding: '12px 16px', borderTop: '1px solid var(--sf-border-light)' }}>
                <Pagination
                  meta={meta}
                  onPageChange={(p) => setCurrentPage(p)}
                  isLoading={isLoading}
                />
              </div>
            )}
          </>
        )}
      </div>

      {/* ── Inventory Logs Modal ───────────────────────────────── */}
      <InventoryLogsModal
        product={selectedProduct}
        isOpen={isLogsModalOpen}
        onClose={() => {
          setIsLogsModalOpen(false);
          setSelectedProduct(null);
        }}
      />

      {/* ── Update Stock Modal ─────────────────────────────────── */}
      <UpdateStockModal
        product={selectedProduct}
        isOpen={isStockModalOpen}
        onClose={() => {
          setIsStockModalOpen(false);
          setSelectedProduct(null);
        }}
        onSuccess={() => {
          setIsStockModalOpen(false);
          setSelectedProduct(null);
          fetchInventory(currentPage);
        }}
      />
    </div>
  );
}

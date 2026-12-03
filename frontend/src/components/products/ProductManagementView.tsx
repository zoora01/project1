import { useEffect, useState } from 'react';
import {
  DollarSign,
  History,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Settings,
  TrendingUp,
  Trash2,
  Power,
} from 'lucide-react';
import Pagination from '../common/Pagination';
import CommodityImage from '../catalog/CommodityImage';
import UpdatePriceModal from './UpdatePriceModal';
import UpdateStockModal from './UpdateStockModal';
import UpdateProductModal from './UpdateProductModal';
import ProductFormModal from './ProductFormModal';
import InventoryLogsModal from './InventoryLogsModal';
import PriceHistoryModal from './PriceHistoryModal';
import apiClient from '../../lib/apiClient';
import {
  formatCurrency,
  formatQuantity,
  getStockStatusInfo,
} from '../../lib/formatters';
import type { Category, PaginationMeta, SupplierProduct } from '../../types/product';

export default function ProductManagementView() {
  const [products, setProducts] = useState<SupplierProduct[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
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
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedStockStatus, setSelectedStockStatus] = useState('');
  const [selectedActiveStatus, setSelectedActiveStatus] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  // Modals state
  const [selectedProduct, setSelectedProduct] = useState<SupplierProduct | null>(null);
  const [isPriceModalOpen, setIsPriceModalOpen] = useState(false);
  const [isStockModalOpen, setIsStockModalOpen] = useState(false);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isLogsModalOpen, setIsLogsModalOpen] = useState(false);
  const [isPriceHistoryModalOpen, setIsPriceHistoryModalOpen] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  useEffect(() => {
    fetchCategories();
  }, []);

  useEffect(() => {
    fetchProducts(currentPage);
  }, [currentPage, selectedCategory, selectedStockStatus, selectedActiveStatus]);

  const fetchCategories = async () => {
    try {
      const res = await apiClient.get('/catalog/categories');
      setCategories(res.data.data || []);
    } catch {
      // Ignore
    }
  };

  const fetchProducts = async (page = 1) => {
    try {
      setIsLoading(true);
      setErrorMessage(null);

      const params: Record<string, any> = {
        page,
        per_page: 15,
      };

      if (searchQuery.trim()) params.q = searchQuery.trim();
      if (selectedCategory) params.category_id = selectedCategory;
      if (selectedStockStatus) params.stock_status = selectedStockStatus;
      if (selectedActiveStatus !== '') params.is_active = selectedActiveStatus;

      const res = await apiClient.get('/admin/catalog-products', { params });
      setProducts(res.data.data || []);
      if (res.data.meta) {
        setMeta(res.data.meta);
      }
    } catch (err: any) {
      setErrorMessage(err.response?.data?.message || 'Gagal memuat daftar produk.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCurrentPage(1);
    fetchProducts(1);
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedCategory('');
    setSelectedStockStatus('');
    setSelectedActiveStatus('');
    setCurrentPage(1);
    setTimeout(() => fetchProducts(1), 0);
  };

  const handleToggleStatus = async (item: SupplierProduct) => {
    const action = item.is_active ? 'menonaktifkan' : 'mengaktifkan';
    if (!window.confirm(`Apakah Anda yakin ingin ${action} produk "${item.name}"?`)) {
      return;
    }

    try {
      await apiClient.patch(`/admin/catalog-products/${item.id}/toggle-status`);
      fetchProducts(currentPage);
    } catch (err: any) {
      alert(err.response?.data?.message || `Gagal ${action} produk.`);
    }
  };

  const handleDeleteProduct = async (item: SupplierProduct) => {
    if (
      !window.confirm(
        `Apakah Anda yakin ingin menghapus / mengarsipkan produk "${item.name}" (${item.sku})? Riwayat transaksi dan pesanan sebelumnya akan tetap aman tersimpan.`
      )
    ) {
      return;
    }

    try {
      await apiClient.delete(`/admin/catalog-products/${item.id}`);
      fetchProducts(currentPage);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Gagal menghapus produk.');
    }
  };

  return (
    <div className="sf-page">
      {/* Header */}
      <div className="sf-page-header">
        <div>
          <h1 className="sf-page-title">Master Produk & Inventaris</h1>
          <p className="sf-page-subtitle">
            Kelola katalog buah dan sayur, penetapan harga jual restoran, penyesuaian stok gudang, dan pemantauan riwayat harga.
          </p>
        </div>
        <div className="sf-page-header-actions">
          <button
            type="button"
            className="sf-btn sf-btn--primary"
            onClick={() => setIsAddModalOpen(true)}
          >
            <Plus size={16} />
            Tambah Produk
          </button>
        </div>
      </div>

      {/* Toolbar & Filters */}
      <div className="sf-toolbar">
        <div className="sf-toolbar-left">
          <form onSubmit={handleSearchSubmit} className="sf-search-box">
            <Search size={16} className="sf-search-icon" />
            <input
              type="text"
              className="sf-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama barang atau kode SKU..."
            />
          </form>

          <select
            className="sf-select"
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="">Semua Kategori</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.products_count ?? 0})
              </option>
            ))}
          </select>

          <select
            className="sf-select"
            value={selectedStockStatus}
            onChange={(e) => {
              setSelectedStockStatus(e.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="">Semua Status Stok</option>
            <option value="IN_STOCK">Tersedia</option>
            <option value="LOW_STOCK">Stok Terbatas (Menipis)</option>
            <option value="OUT_OF_STOCK">Habis Stok</option>
          </select>

          <select
            className="sf-select"
            value={selectedActiveStatus}
            onChange={(e) => {
              setSelectedActiveStatus(e.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="">Semua Status Aktif</option>
            <option value="1">Aktif</option>
            <option value="0">Nonaktif</option>
          </select>
        </div>

        <div className="sf-toolbar-right">
          <button
            type="button"
            className="sf-btn sf-btn--secondary sf-btn--sm"
            onClick={handleResetFilters}
            title="Reset filter pencarian"
          >
            Reset Filter
          </button>
          <button
            type="button"
            className="sf-btn sf-btn--secondary sf-btn--sm"
            onClick={() => fetchProducts(currentPage)}
            title="Muat ulang data"
            disabled={isLoading}
          >
            <RefreshCw size={14} className={isLoading ? 'sf-btn-spinner' : ''} />
            Segarkan
          </button>
        </div>
      </div>

      {/* Error alert */}
      {errorMessage && (
        <div className="sf-alert-card sf-alert-card--error" role="alert">
          <div className="sf-alert-card__content">
            <div className="sf-alert-card__title">Gagal Memuat Produk</div>
            <div className="sf-alert-card__message">{errorMessage}</div>
          </div>
        </div>
      )}

      {/* Table Card */}
      <div className="sf-table-card">
        {isLoading ? (
          <div style={{ padding: '40px 0', textAlign: 'center' }}>
            <div className="sf-loading-spinner" style={{ margin: '0 auto 12px' }} />
            <span style={{ fontSize: '13px', color: 'var(--sf-text-muted)' }}>
              Memuat data master produk...
            </span>
          </div>
        ) : products.length === 0 ? (
          <div className="sf-empty-state-card" style={{ border: 'none' }}>
            <div className="sf-empty-state__title">Tidak ada produk ditemukan</div>
            <p className="sf-empty-state__desc">
              Tidak ada produk yang cocok dengan filter pencarian saat ini. Silakan ubah filter atau tambahkan produk baru.
            </p>
          </div>
        ) : (
          <>
            <div className="sf-table-wrapper">
              <table className="sf-table">
                <thead>
                  <tr>
                    <th style={{ width: 72, textAlign: 'center' }}>Foto</th>
                    <th>Kode Barang</th>
                    <th>Nama Komoditas</th>
                    <th>Kategori</th>
                    <th style={{ textAlign: 'right' }}>Harga Jual</th>
                    <th style={{ textAlign: 'right' }}>Stok Fisik</th>
                    <th style={{ textAlign: 'right' }}>Hold</th>
                    <th style={{ textAlign: 'right' }}>Stok Tersedia</th>
                    <th>Satuan</th>
                    <th>Ketersediaan</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'center' }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((item) => {
                    const statusInfo = getStockStatusInfo(item.stock_status);
                    const isOutOfStock = item.available_stock <= 0;
                    const isLowStock = !isOutOfStock && item.available_stock <= item.minimum_stock;

                    return (
                      <tr key={item.id}>
                        <td style={{ textAlign: 'center', padding: '6px 8px' }}>
                          <CommodityImage
                            src={item.image_url}
                            alt={item.name}
                            categorySlug={item.category_slug}
                            categoryName={item.category_name}
                            size={54}
                          />
                        </td>
                        <td className="sf-table-sku">{item.sku}</td>
                        <td>
                          <div style={{ fontWeight: 600 }}>{item.name}</div>
                          {item.description && (
                            <div
                              style={{
                                fontSize: '11px',
                                color: 'var(--sf-text-muted)',
                                maxWidth: '240px',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {item.description}
                            </div>
                          )}
                        </td>
                        <td style={{ color: 'var(--sf-text-secondary)', fontSize: '12px' }}>
                          {item.category_name || '—'}
                        </td>
                        <td className="sf-table-amount" style={{ textAlign: 'right' }}>
                          {formatCurrency(item.unit_price)}
                        </td>
                        <td className="sf-table-num" style={{ textAlign: 'right' }}>
                          {formatQuantity(item.physical_stock)}
                        </td>
                        <td
                          className="sf-table-num"
                          style={{
                            textAlign: 'right',
                            color: item.reserved_stock > 0 ? 'var(--sf-warning-text)' : 'inherit',
                          }}
                        >
                          {formatQuantity(item.reserved_stock)}
                        </td>
                        <td
                          className="sf-table-num"
                          style={{
                            textAlign: 'right',
                            fontWeight: 700,
                            color: isOutOfStock
                              ? 'var(--sf-error-text)'
                              : isLowStock
                              ? 'var(--sf-warning-text)'
                              : 'var(--sf-text-primary)',
                          }}
                        >
                          {formatQuantity(item.available_stock)}
                        </td>
                        <td>{item.unit}</td>
                        <td>
                          <span className={`sf-badge sf-badge--${statusInfo.variant}`}>
                            {statusInfo.label}
                          </span>
                        </td>
                        <td>
                          <span
                            className={`sf-badge ${
                              item.is_active ? 'sf-badge--active' : 'sf-badge--inactive'
                            }`}
                          >
                            {item.is_active ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </td>
                        <td>
                          <div className="sf-btn-group" style={{ justifyContent: 'center' }}>
                            <button
                              type="button"
                              className="sf-btn sf-btn--secondary sf-btn--sm"
                              onClick={() => {
                                setSelectedProduct(item);
                                setIsPriceModalOpen(true);
                              }}
                              title="Ubah Harga Jual"
                            >
                              <DollarSign size={13} />
                              Harga
                            </button>

                            <button
                              type="button"
                              className="sf-btn sf-btn--secondary sf-btn--sm"
                              onClick={() => {
                                setSelectedProduct(item);
                                setIsStockModalOpen(true);
                              }}
                              title="Sesuaikan Stok Gudang"
                            >
                              <Layers size={13} />
                              Stok
                            </button>

                            <button
                              type="button"
                              className="sf-btn sf-btn--secondary sf-btn--sm"
                              onClick={() => {
                                setSelectedProduct(item);
                                setIsPriceHistoryModalOpen(true);
                              }}
                              title="Lihat Riwayat Perubahan Harga"
                            >
                              <TrendingUp size={13} />
                              Riwayat
                            </button>

                            <button
                              type="button"
                              className="sf-btn sf-btn--ghost sf-btn--sm"
                              onClick={() => {
                                setSelectedProduct(item);
                                setIsDetailModalOpen(true);
                              }}
                              title="Ubah Data Produk"
                            >
                              <Settings size={14} />
                            </button>

                            <button
                              type="button"
                              className="sf-btn sf-btn--ghost sf-btn--sm"
                              onClick={() => {
                                setSelectedProduct(item);
                                setIsLogsModalOpen(true);
                              }}
                              title="Lihat Riwayat Mutasi Stok"
                            >
                              <History size={14} />
                            </button>

                            <button
                              type="button"
                              className="sf-btn sf-btn--ghost sf-btn--sm"
                              onClick={() => handleToggleStatus(item)}
                              title={item.is_active ? 'Nonaktifkan Produk' : 'Aktifkan Produk'}
                              style={{ color: item.is_active ? 'var(--sf-warning-text)' : 'var(--sf-success-text)' }}
                            >
                              <Power size={14} />
                            </button>

                            <button
                              type="button"
                              className="sf-btn sf-btn--ghost sf-btn--sm"
                              onClick={() => handleDeleteProduct(item)}
                              title="Hapus / Arsipkan Produk (Soft Delete)"
                              style={{ color: 'var(--sf-error-text)' }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <Pagination
              meta={meta}
              onPageChange={(page) => {
                setCurrentPage(page);
              }}
              isLoading={isLoading}
            />
          </>
        )}
      </div>

      {/* Modals */}
      <UpdatePriceModal
        product={selectedProduct}
        isOpen={isPriceModalOpen}
        onClose={() => {
          setIsPriceModalOpen(false);
          setSelectedProduct(null);
        }}
        onSuccess={() => fetchProducts(currentPage)}
      />

      <UpdateStockModal
        product={selectedProduct}
        isOpen={isStockModalOpen}
        onClose={() => {
          setIsStockModalOpen(false);
          setSelectedProduct(null);
        }}
        onSuccess={() => fetchProducts(currentPage)}
      />

      <UpdateProductModal
        product={selectedProduct}
        isOpen={isDetailModalOpen}
        onClose={() => {
          setIsDetailModalOpen(false);
          setSelectedProduct(null);
        }}
        onSuccess={() => fetchProducts(currentPage)}
      />

      <PriceHistoryModal
        product={selectedProduct}
        isOpen={isPriceHistoryModalOpen}
        onClose={() => {
          setIsPriceHistoryModalOpen(false);
          setSelectedProduct(null);
        }}
      />

      <InventoryLogsModal
        product={selectedProduct}
        isOpen={isLogsModalOpen}
        onClose={() => {
          setIsLogsModalOpen(false);
          setSelectedProduct(null);
        }}
      />

      <ProductFormModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSuccess={() => fetchProducts(1)}
      />
    </div>
  );
}


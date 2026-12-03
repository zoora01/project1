import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Eye,
  Flame,
  Info,
  LayoutGrid,
  List,
  Minus,
  Plus,
  RefreshCw,
  Search,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import Pagination from '../components/common/Pagination';
import Modal from '../components/common/Modal';
import CommodityCard from '../components/catalog/CommodityCard';
import CommodityImage from '../components/catalog/CommodityImage';
import apiClient from '../lib/apiClient';
import {
  formatCurrency,
  formatDate,
  formatQuantity,
  getStockStatusInfo,
} from '../lib/formatters';
import {
  addToCart,
  clearCart,
  getCart,
  getCartTotals,
  removeFromCart,
  updateCartQuantity,
} from '../lib/cartStorage';
import type { Category, PaginationMeta, SupplierProduct } from '../types/product';
import type { CartItem } from '../types/order';

export default function CatalogPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isRestaurant = user?.role === 'RESTAURANT';

  const [products, setProducts] = useState<SupplierProduct[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({
    current_page: 1,
    last_page: 1,
    per_page: 24,
    total: 0,
  });

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [cartSuccessNotice, setCartSuccessNotice] = useState<string | null>(null);

  // Cart state
  const [cartItems, setCartItems] = useState<CartItem[]>(() => (isRestaurant ? getCart(user?.id) : []));

  useEffect(() => {
    if (!isRestaurant) return;
    const updateLocalCart = () => {
      setCartItems(getCart(user?.id));
    };
    window.addEventListener('sf-cart-updated', updateLocalCart);
    return () => window.removeEventListener('sf-cart-updated', updateLocalCart);
  }, [user?.id, isRestaurant]);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedStockStatus, setSelectedStockStatus] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  // View Mode: 'grid' (default card layout) or 'table'
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  // Detail Modal
  const [selectedProduct, setSelectedProduct] = useState<SupplierProduct | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

  // Quick Catalog (Tahap 7B): Frequently ordered & floating cart summary modal
  const [frequentProducts, setFrequentProducts] = useState<SupplierProduct[]>([]);
  const [isCartModalOpen, setIsCartModalOpen] = useState(false);

  useEffect(() => {
    fetchCategories();
    if (isRestaurant) {
      apiClient
        .get('/catalog/frequently-ordered')
        .then((res) => setFrequentProducts(res.data.data || []))
        .catch(() => { });

      const currentCart = getCart(user?.id);
      if (currentCart.length > 0) {
        apiClient
          .get('/catalog', { params: { per_page: 200 } })
          .then((res) => {
            const activeIds = new Set<number>(
              ((res.data?.data as SupplierProduct[]) || []).map((p) => p.id)
            );
            let removedCount = 0;
            for (const item of currentCart) {
              if (!activeIds.has(item.supplier_product_id)) {
                removeFromCart(item.supplier_product_id, user?.id);
                removedCount++;
              }
            }
            if (removedCount > 0) {
              setCartItems(getCart(user?.id));
              setCartSuccessNotice(
                `${removedCount} produk yang sudah tidak tersedia telah dibersihkan dari keranjang Anda.`
              );
            }
          })
          .catch(() => {});
      }
    }
  }, [isRestaurant, user?.id]);

  useEffect(() => {
    fetchCatalog(currentPage);
  }, [currentPage, selectedCategory, selectedStockStatus]);

  const fetchCategories = async () => {
    try {
      const res = await apiClient.get('/catalog/categories');
      setCategories(res.data.data || []);
    } catch {
      // Ignore
    }
  };

  const fetchCatalog = async (page = 1) => {
    try {
      setIsLoading(true);
      setErrorMessage(null);

      const params: Record<string, any> = {
        page,
        per_page: 24,
      };

      if (searchQuery.trim()) params.q = searchQuery.trim();
      if (selectedCategory) params.category = selectedCategory;
      if (selectedStockStatus) params.stock_status = selectedStockStatus;

      const res = await apiClient.get('/catalog', { params });
      setProducts(res.data.data || []);
      if (res.data.meta) {
        setMeta(res.data.meta);
      }
    } catch (err: any) {
      setErrorMessage(err.response?.data?.message || 'Gagal memuat katalog komoditas.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCurrentPage(1);
    fetchCatalog(1);
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedCategory('');
    setSelectedStockStatus('');
    setCurrentPage(1);
    setTimeout(() => fetchCatalog(1), 0);
  };

  const handleAddToCart = (product: SupplierProduct, quantity = 1) => {
    setErrorMessage(null);
    const result = addToCart(product, quantity, user?.id);
    if (!result.success) {
      setErrorMessage(result.message || 'Gagal menambahkan produk ke keranjang.');
      return;
    }
    setCartItems(result.cart);
    setCartSuccessNotice(`"${product.name}" (${quantity} ${product.unit}) berhasil dimasukkan ke keranjang.`);
    setTimeout(() => {
      setCartSuccessNotice(null);
    }, 4000);
  };

  const cartTotals = getCartTotals(cartItems);
  const cartProductIds = new Set(cartItems.map((i) => i.supplier_product_id));

  return (
    <div
      className="sf-page"
      style={{ paddingBottom: isRestaurant && cartItems.length > 0 ? 88 : undefined }}
    >
      {/* Header */}
      <div className="sf-page-header">
        <div>
          <h1 className="sf-page-title">Katalog Pengadaan Komoditas B2B</h1>
          <p className="sf-page-subtitle">
            Daftar harga transparan, spesifikasi bahan baku, dan ketersediaan stok aktual dari mitra supplier resmi.
          </p>
        </div>
        <div className="sf-page-header-actions" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {isRestaurant && cartItems.length > 0 && (
            <button
              type="button"
              className="sf-btn sf-btn-primary"
              onClick={() => navigate('/purchase-orders', { state: { openCart: true } })}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              title="Lihat Keranjang dan Buat Purchase Order"
            >
              <ShoppingCart size={15} />
              <span>
                Keranjang ({cartItems.length}) • {formatCurrency(cartTotals.subtotal)}
              </span>
            </button>
          )}
          <div className="sf-timestamp-note">
            Total <strong>{meta.total}</strong> komoditas tersedia
          </div>
        </div>
      </div>

      {/* Cart Success Toast Notice */}
      {cartSuccessNotice && (
        <div
          className="sf-alert-card"
          style={{
            borderColor: '#bbf7d0',
            backgroundColor: '#f0fdf4',
            marginBottom: 14,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
          role="status"
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CheckCircle2 size={16} color="#15803d" />
            <span style={{ fontSize: 13, color: '#166534', fontWeight: 500 }}>
              {cartSuccessNotice}
            </span>
          </div>
          <button
            type="button"
            className="sf-btn sf-btn--secondary sf-btn--sm"
            style={{ fontSize: 12, padding: '3px 8px' }}
            onClick={() => navigate('/purchase-orders', { state: { openCart: true } })}
          >
            Lihat Keranjang & Lanjutkan ➔
          </button>
        </div>
      )}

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
              placeholder="Cari nama buah, sayur, atau SKU..."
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
              <option key={c.id} value={c.slug}>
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
            <option value="">Semua Ketersediaan</option>
            <option value="IN_STOCK">Tersedia Cukup</option>
            <option value="LOW_STOCK">Stok Terbatas (Menipis)</option>
            <option value="OUT_OF_STOCK">Habis Stok</option>
          </select>
        </div>

        <div className="sf-toolbar-right">
          <div style={{ display: 'inline-flex', border: '1px solid var(--sf-border)', borderRadius: 'var(--sf-radius)', overflow: 'hidden' }}>
            <button
              type="button"
              className={`sf-btn sf-btn--sm ${viewMode === 'grid' ? 'sf-btn-primary' : 'sf-btn--secondary'}`}
              style={{ borderRadius: 0, border: 'none', padding: '5px 10px', display: 'flex', alignItems: 'center', gap: 5 }}
              onClick={() => setViewMode('grid')}
              title="Tampilan Kartu Komoditas"
            >
              <LayoutGrid size={13} />
              <span>Kartu</span>
            </button>
            <button
              type="button"
              className={`sf-btn sf-btn--sm ${viewMode === 'table' ? 'sf-btn-primary' : 'sf-btn--secondary'}`}
              style={{ borderRadius: 0, border: 'none', padding: '5px 10px', display: 'flex', alignItems: 'center', gap: 5 }}
              onClick={() => setViewMode('table')}
              title="Tampilan Tabel Komoditas"
            >
              <List size={13} />
              <span>Tabel</span>
            </button>
          </div>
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
            onClick={() => fetchCatalog(currentPage)}
            title="Muat ulang katalog"
            disabled={isLoading}
          >
            <RefreshCw size={14} className={isLoading ? 'sf-btn-spinner' : ''} />
            Segarkan
          </button>
        </div>
      </div>

      {/* Quick Category Chips (Tahap 7B) */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          flexWrap: 'wrap',
          marginBottom: 14,
        }}
      >
        <button
          type="button"
          className={`sf-btn sf-btn--sm ${selectedCategory === '' ? 'sf-btn--primary' : 'sf-btn--secondary'}`}
          style={{ borderRadius: 999, padding: '5px 14px', fontSize: 12.5, width: 'auto' }}
          onClick={() => {
            setSelectedCategory('');
            setCurrentPage(1);
          }}
        >
          Semua
        </button>
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`sf-btn sf-btn--sm ${selectedCategory === c.slug ? 'sf-btn--primary' : 'sf-btn--secondary'}`}
            style={{ borderRadius: 999, padding: '5px 14px', fontSize: 12.5, width: 'auto' }}
            onClick={() => {
              setSelectedCategory(selectedCategory === c.slug ? '' : c.slug);
              setCurrentPage(1);
            }}
          >
            {c.name}
          </button>
        ))}
      </div>

      {/* Frequently Ordered Section (Restaurant only, Tahap 7B) */}
      {isRestaurant && frequentProducts.length > 0 && !searchQuery.trim() && !selectedCategory && (
        <div
          className="sf-card"
          style={{
            marginBottom: 16,
            padding: '14px 16px',
            borderColor: '#fed7aa',
            backgroundColor: '#fffbf5',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
            <Flame size={16} color="#ea580c" />
            <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#9a3412' }}>
              Sering Dipesan oleh Restoran Anda
            </h3>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))',
              gap: 10,
            }}
          >
            {frequentProducts.map((fp) => {
              const fpOut = fp.available_stock <= 0;
              const fpInCart = cartProductIds.has(fp.id);
              const step = fp.unit?.toLowerCase().includes('kg') ? 0.5 : 1;
              return (
                <div
                  key={fp.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '8px 10px',
                    backgroundColor: '#fff',
                    borderRadius: 8,
                    border: '1px solid #e2e8f0',
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        fontWeight: 600,
                        fontSize: 13,
                        color: '#0f172a',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                      title={fp.name}
                    >
                      {fp.name}
                    </div>
                    <div style={{ fontSize: 12, color: '#1a4f8a', fontWeight: 600 }}>
                      {formatCurrency(fp.unit_price)} / {fp.unit}
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`sf-btn sf-btn--sm ${fpInCart ? 'sf-btn--incart' : 'sf-btn--primary'}`}
                    onClick={() => handleAddToCart(fp, step === 0.5 ? 1 : 1)}
                    disabled={fpOut}
                    style={{ flexShrink: 0, padding: '5px 10px', fontSize: 12, width: 'auto' }}
                  >
                    <Plus size={12} />
                    <span>{fpOut ? 'Habis' : fpInCart ? '+1' : 'Pesan'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Error alert */}
      {errorMessage && (
        <div className="sf-alert-card sf-alert-card--error" role="alert">
          <div className="sf-alert-card__content">
            <div className="sf-alert-card__title">Pemberitahuan</div>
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
              Memuat katalog produk aktif...
            </span>
          </div>
        ) : products.length === 0 ? (
          <div className="sf-empty-state-card" style={{ border: 'none' }}>
            <div className="sf-empty-state__title">Tidak ada komoditas ditemukan</div>
            <p className="sf-empty-state__desc">
              Silakan sesuaikan kata kunci pencarian atau pilih kategori yang berbeda.
            </p>
          </div>
        ) : (
          <>
            {viewMode === 'grid' ? (
              <div className="sf-commodity-catalog-grid" style={{ marginBottom: 16 }}>
                {products.map((item) => (
                  <CommodityCard
                    key={item.id}
                    product={item}
                    actionType="order"
                    isRestaurant={isRestaurant}
                    inCart={cartProductIds.has(item.id)}
                    onAction={(prod, qty) => handleAddToCart(prod, qty || 1)}
                    onDetail={(prod) => {
                      setSelectedProduct(prod);
                      setIsDetailModalOpen(true);
                    }}
                  />
                ))}
              </div>
            ) : (
              <div className="sf-table-wrapper">
                <table className="sf-table">
                  <thead>
                    <tr>
                      <th style={{ width: 72, textAlign: 'center' }}>Foto</th>
                      <th>SKU</th>
                      <th>Nama Komoditas</th>
                      <th>Kategori</th>
                      <th>Mitra Supplier</th>
                      <th style={{ textAlign: 'right' }}>Harga Satuan</th>
                      <th>Satuan</th>
                      <th style={{ textAlign: 'right' }}>Stok Tersedia</th>
                      <th>Status Ketersediaan</th>
                      <th style={{ textAlign: 'center' }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {products.map((item) => {
                      const statusInfo = getStockStatusInfo(item.stock_status);
                      const isOutOfStock = item.available_stock <= 0;
                      const isLowStock = !isOutOfStock && item.available_stock <= item.minimum_stock;
                      const inCart = cartProductIds.has(item.id);

                      return (
                        <tr key={item.id}>
                          <td style={{ textAlign: 'center', padding: '6px 8px' }}>
                            <CommodityImage
                              src={item.image_url}
                              alt={item.name}
                              categorySlug={item.category_slug}
                              categoryName={item.category_name}
                              size={56}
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
                          <td style={{ fontSize: '12px', fontWeight: 500 }}>
                            {item.supplier_name || 'PT Wiragati Utama'}
                          </td>
                          <td className="sf-table-amount" style={{ textAlign: 'right' }}>
                            {formatCurrency(item.unit_price)}
                          </td>
                          <td style={{ fontWeight: 500 }}>/{item.unit}</td>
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
                            {formatQuantity(item.available_stock)} {item.stock_unit || item.unit}
                          </td>
                          <td>
                            <span className={`sf-badge sf-badge--${statusInfo.variant}`}>
                              {statusInfo.label}
                            </span>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <div style={{ display: 'flex', gap: 6, justifyContent: 'center', alignItems: 'center' }}>
                              {isRestaurant && (
                                <button
                                  type="button"
                                  className={`sf-btn sf-btn-primary sf-btn--sm ${inCart ? 'sf-btn--incart' : ''}`}
                                  onClick={() => handleAddToCart(item, 1)}
                                  disabled={isOutOfStock}
                                  title={isOutOfStock ? 'Stok habis' : inCart ? 'Tambah kuantitas di keranjang' : 'Tambah ke Keranjang'}
                                  style={{ padding: '3px 8px', fontSize: 11.5 }}
                                >
                                  <ShoppingCart size={12} />
                                  <span>{isOutOfStock ? 'Habis' : inCart ? '+1' : 'Pesan'}</span>
                                </button>
                              )}
                              <button
                                type="button"
                                className="sf-btn sf-btn--secondary sf-btn--sm"
                                onClick={() => {
                                  setSelectedProduct(item);
                                  setIsDetailModalOpen(true);
                                }}
                                title="Lihat Detail Spesifikasi"
                                style={{ padding: '3px 8px', fontSize: 11.5 }}
                              >
                                <Eye size={12} />
                                Detail
                              </button>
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
            <Pagination
              meta={meta}
              onPageChange={(page) => setCurrentPage(page)}
              isLoading={isLoading}
            />
          </>
        )}
      </div>

      {/* Floating Cart Button for Restaurant */}
      {isRestaurant && cartItems.length > 0 && (
        <div
          style={{
            position: 'fixed',
            bottom: 24,
            right: 28,
            zIndex: 40,
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.18)',
            borderRadius: 30,
          }}
        >
          <button
            type="button"
            className="sf-btn sf-btn-primary"
            style={{
              padding: '10px 20px',
              borderRadius: 30,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 13.5,
              fontWeight: 600,
            }}
            onClick={() => navigate('/purchase-orders', { state: { openCart: true } })}
            title="Lanjut ke pembuatan Purchase Order"
          >
            <ShoppingCart size={17} />
            <span>
              Keranjang ({cartItems.length} Item) • {formatCurrency(cartTotals.subtotal)}
            </span>
            <span style={{ fontSize: 12, opacity: 0.9 }}>➔</span>
          </button>
        </div>
      )}

      {/* Read-Only Product Detail Modal */}
      {selectedProduct && (
        <Modal
          isOpen={isDetailModalOpen}
          onClose={() => {
            setIsDetailModalOpen(false);
            setSelectedProduct(null);
          }}
          title={`Detail Komoditas: ${selectedProduct.name}`}
          footer={
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, width: '100%' }}>
              <button
                type="button"
                className="sf-btn sf-btn--secondary"
                onClick={() => {
                  setIsDetailModalOpen(false);
                  setSelectedProduct(null);
                }}
              >
                Tutup
              </button>
              {isRestaurant && selectedProduct.available_stock > 0 && (
                <button
                  type="button"
                  className="sf-btn sf-btn-primary"
                  onClick={() => {
                    const prod = selectedProduct;
                    handleAddToCart(prod, 1);
                    setIsDetailModalOpen(false);
                    setSelectedProduct(null);
                    navigate('/purchase-orders', { state: { openCart: true } });
                  }}
                >
                  <ShoppingCart size={14} />
                  Pesan Komoditas Ini
                </button>
              )}
            </div>
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {/* Commodity Header with Image */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '14px 16px', background: '#f8fafc', borderRadius: 8, border: '1px solid var(--sf-border)', flexWrap: 'wrap' }}>
              <CommodityImage
                src={selectedProduct.image_url}
                alt={selectedProduct.name}
                categorySlug={selectedProduct.category_slug}
                categoryName={selectedProduct.category_name}
                size={144}
              />
              <div style={{ minWidth: 220, flex: 1 }}>
                <h3 style={{ margin: '0 0 4px', fontSize: 16, fontWeight: 700, color: 'var(--sf-text-primary)' }}>
                  {selectedProduct.name}
                </h3>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span className="sf-table-sku">{selectedProduct.sku}</span>
                  {selectedProduct.category_name && (
                    <span className="sf-commodity-card-cat-badge">{selectedProduct.category_name}</span>
                  )}
                  <span className={`sf-badge sf-badge--${getStockStatusInfo(selectedProduct.stock_status).variant}`}>
                    {getStockStatusInfo(selectedProduct.stock_status).label}
                  </span>
                </div>
              </div>
            </div>

            <div className="sf-notice-card" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Info size={18} style={{ color: 'var(--sf-primary)', flexShrink: 0 }} />
              <div style={{ fontSize: '12.5px', color: 'var(--sf-text-secondary)' }}>
                Informasi katalog ini disediakan resmi oleh supplier untuk keperluan pengadaan dapur restoran.
              </div>
            </div>

            <div className="sf-detail-table">
              <div className="sf-detail-row">
                <span className="sf-detail-label">Nama Komoditas</span>
                <span className="sf-detail-value">{selectedProduct.name}</span>
              </div>
              <div className="sf-detail-row">
                <span className="sf-detail-label">Kode SKU</span>
                <span className="sf-detail-value" style={{ fontFamily: 'monospace' }}>
                  {selectedProduct.sku}
                </span>
              </div>
              <div className="sf-detail-row">
                <span className="sf-detail-label">Kategori</span>
                <span className="sf-detail-value">{selectedProduct.category_name || '—'}</span>
              </div>
              <div className="sf-detail-row">
                <span className="sf-detail-label">Mitra Supplier</span>
                <span className="sf-detail-value">{selectedProduct.supplier_name || 'PT Wiragati Utama'}</span>
              </div>
              <div className="sf-detail-row">
                <span className="sf-detail-label">Harga Satuan</span>
                <span className="sf-detail-value" style={{ fontWeight: 700, color: 'var(--sf-primary)' }}>
                  {formatCurrency(selectedProduct.unit_price)} per {selectedProduct.unit}
                </span>
              </div>
              <div className="sf-detail-row">
                <span className="sf-detail-label">Stok Tersedia</span>
                <span className="sf-detail-value" style={{ fontWeight: 600 }}>
                  {formatQuantity(selectedProduct.available_stock)} {selectedProduct.stock_unit || selectedProduct.unit}
                </span>
              </div>
              <div className="sf-detail-row">
                <span className="sf-detail-label">Status Pasokan</span>
                <span className="sf-detail-value">
                  <span className={`sf-badge sf-badge--${getStockStatusInfo(selectedProduct.stock_status).variant}`}>
                    {getStockStatusInfo(selectedProduct.stock_status).label}
                  </span>
                </span>
              </div>
              <div className="sf-detail-row">
                <span className="sf-detail-label">Tingkat Ketahanan</span>
                <span className="sf-detail-value">
                  {selectedProduct.perishability === 'high'
                    ? 'Tinggi (Komoditas segar panen harian)'
                    : selectedProduct.perishability === 'low'
                      ? 'Rendah (Tahan lama / Bahan kering)'
                      : 'Sedang (Tahan beberapa hari)'}
                </span>
              </div>
              <div className="sf-detail-row">
                <span className="sf-detail-label">Deskripsi / Mutu</span>
                <span className="sf-detail-value">
                  {selectedProduct.description || 'Komoditas segar pasokan standar supplier.'}
                </span>
              </div>
              <div className="sf-detail-row">
                <span className="sf-detail-label">Pembaruan Terakhir</span>
                <span className="sf-detail-value">{formatDate(selectedProduct.updated_at)}</span>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Floating Cart Bar (Tahap 7B - always accessible at bottom, especially mobile) */}
      {isRestaurant && cartItems.length > 0 && (
        <div
          style={{
            position: 'fixed',
            bottom: 16,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 45,
            width: 'min(580px, calc(100vw - 32px))',
            background: 'linear-gradient(135deg, #064e3b 0%, #047857 100%)',
            color: '#ffffff',
            borderRadius: 16,
            border: '1px solid rgba(167, 243, 208, 0.25)',
            padding: '10px 14px',
            boxShadow: '0 10px 25px -5px rgba(6, 78, 59, 0.35)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <button
            type="button"
            onClick={() => setIsCartModalOpen(true)}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              cursor: 'pointer',
              padding: 0,
              textAlign: 'left',
              flex: 1,
            }}
          >
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                backgroundColor: 'rgba(255, 255, 255, 0.16)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <ShoppingCart size={18} color="#fff" />
            </div>
            <div>
              <div style={{ fontSize: 12, color: '#cbd5e1' }}>
                {cartItems.length} Item di Keranjang (ketuk untuk ubah)
              </div>
              <div style={{ fontSize: 15, fontWeight: 700 }}>
                {formatCurrency(cartTotals.subtotal)}
              </div>
            </div>
          </button>
          <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
            <button
              type="button"
              className="sf-btn sf-btn--secondary sf-btn--sm"
              onClick={() => setIsCartModalOpen(true)}
              style={{ fontSize: 12 }}
            >
              Ubah
            </button>
            <button
              type="button"
              className="sf-btn sf-btn-primary sf-btn--sm"
              onClick={() => navigate('/purchase-orders', { state: { openCart: true } })}
              style={{ fontSize: 12.5, fontWeight: 600 }}
            >
              Checkout ➔
            </button>
          </div>
        </div>
      )}

      {/* Quick Cart Summary Modal (edit quantities directly without leaving catalog) */}
      <Modal
        isOpen={isCartModalOpen}
        onClose={() => setIsCartModalOpen(false)}
        title={`Keranjang Belanja (${cartItems.length} Item)`}
        size="default"
        footer={
          <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="sf-btn sf-btn--danger sf-btn--sm"
              onClick={() => {
                clearCart(user?.id);
                setCartItems([]);
                setIsCartModalOpen(false);
              }}
            >
              Kosongkan
            </button>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <span style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a' }}>
                Total: {formatCurrency(cartTotals.subtotal)}
              </span>
              <button
                type="button"
                className="sf-btn sf-btn-primary"
                onClick={() => {
                  setIsCartModalOpen(false);
                  navigate('/purchase-orders', { state: { openCart: true } });
                }}
              >
                Lanjut Checkout
              </button>
            </div>
          </div>
        }
      >
        {cartItems.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '24px 0', color: '#64748b' }}>
            Keranjang masih kosong.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {cartItems.map((item) => {
              const isKg = item.unit?.toLowerCase().includes('kg');
              const step = isKg ? 0.5 : 1;
              return (
                <div
                  key={item.supplier_product_id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '10px 12px',
                    border: '1px solid var(--sf-border)',
                    borderRadius: 10,
                    backgroundColor: 'var(--sf-surface-well)',
                  }}
                >
                  <CommodityImage
                    src={item.image_url}
                    alt={item.product_name}
                    categorySlug={item.category_slug}
                    categoryName={item.category_name}
                    size={44}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--sf-text-primary)' }}>
                      {item.product_name}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--sf-text-muted)' }}>
                      {formatCurrency(item.unit_price)} / {item.unit} • Subtotal:{' '}
                      <strong style={{ color: 'var(--sf-primary)' }}>
                        {formatCurrency(item.unit_price * item.ordered_quantity)}
                      </strong>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <button
                      type="button"
                      className="sf-btn sf-btn--secondary sf-btn--sm"
                      style={{ padding: '4px 7px' }}
                      onClick={() => {
                        const next = Math.round((item.ordered_quantity - step) * 100) / 100;
                        setCartItems(updateCartQuantity(item.supplier_product_id, next, user?.id));
                      }}
                    >
                      <Minus size={12} />
                    </button>
                    <span style={{ minWidth: 42, textAlign: 'center', fontWeight: 600, fontSize: 13 }}>
                      {formatQuantity(item.ordered_quantity)} {item.unit}
                    </span>
                    <button
                      type="button"
                      className="sf-btn sf-btn--secondary sf-btn--sm"
                      style={{ padding: '4px 7px' }}
                      onClick={() => {
                        const next = Math.round((item.ordered_quantity + step) * 100) / 100;
                        setCartItems(updateCartQuantity(item.supplier_product_id, next, user?.id));
                      }}
                    >
                      <Plus size={12} />
                    </button>
                    <button
                      type="button"
                      className="sf-btn sf-btn--danger sf-btn--sm"
                      style={{ padding: '4px 7px' }}
                      onClick={() => setCartItems(removeFromCart(item.supplier_product_id, user?.id))}
                      title="Hapus item"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Modal>
    </div>
  );
}

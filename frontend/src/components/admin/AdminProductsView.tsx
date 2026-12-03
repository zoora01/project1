import { useEffect, useState } from 'react';
import {
  Edit2,
  FolderTree,
  Package,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import Pagination from '../common/Pagination';
import AdminMasterProductModal from './AdminMasterProductModal';
import AdminCategoryModal from './AdminCategoryModal';
import CommodityImage from '../catalog/CommodityImage';
import apiClient from '../../lib/apiClient';
import type { Category, MasterProduct, PaginationMeta } from '../../types/product';

type ActiveTab = 'products' | 'categories';

export default function AdminProductsView() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('products');

  // Master Products State
  const [products, setProducts] = useState<MasterProduct[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({
    current_page: 1,
    last_page: 1,
    per_page: 20,
    total: 0,
  });

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Filters for products
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedActive, setSelectedActive] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  // Modals
  const [selectedProduct, setSelectedProduct] = useState<MasterProduct | null>(null);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);

  const [selectedCategoryItem, setSelectedCategoryItem] = useState<Category | null>(null);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);

  useEffect(() => {
    fetchCategories();
  }, []);

  useEffect(() => {
    if (activeTab === 'products') {
      fetchProducts(currentPage);
    } else {
      fetchCategories();
    }
  }, [activeTab, currentPage, selectedCategory, selectedActive]);

  const fetchCategories = async () => {
    try {
      const res = await apiClient.get('/admin/categories');
      setCategories(res.data.data || []);
    } catch (err: any) {
      setErrorMessage(err.response?.data?.message || 'Gagal memuat daftar kategori.');
    }
  };

  const fetchProducts = async (page = 1) => {
    try {
      setIsLoading(true);
      setErrorMessage(null);

      const params: Record<string, any> = {
        page,
        per_page: 20,
      };

      if (searchQuery.trim()) params.q = searchQuery.trim();
      if (selectedCategory) params.category_id = selectedCategory;
      if (selectedActive !== '') params.is_active = selectedActive;

      const res = await apiClient.get('/admin/products', { params });
      setProducts(res.data.data || []);
      if (res.data.meta) {
        setMeta(res.data.meta);
      }
    } catch (err: any) {
      setErrorMessage(err.response?.data?.message || 'Gagal memuat master produk.');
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
    setSelectedActive('');
    setCurrentPage(1);
    setTimeout(() => fetchProducts(1), 0);
  };

  const handleDeleteProduct = async (prod: MasterProduct) => {
    if (
      !window.confirm(
        `Apakah Anda yakin ingin menghapus master produk "${prod.name}"? Jika produk memiliki pasokan aktif, sistem akan menolak penghapusan.`
      )
    ) {
      return;
    }

    try {
      await apiClient.delete(`/admin/products/${prod.id}`);
      fetchProducts(currentPage);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Gagal menghapus produk.');
    }
  };

  const handleDeleteCategory = async (cat: Category) => {
    if (
      !window.confirm(
        `Apakah Anda yakin ingin menghapus kategori "${cat.name}"? Kategori dengan produk terkait tidak dapat dihapus.`
      )
    ) {
      return;
    }

    try {
      await apiClient.delete(`/admin/categories/${cat.id}`);
      fetchCategories();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Gagal menghapus kategori.');
    }
  };

  const renderPerishabilityBadge = (level: string) => {
    switch (level?.toLowerCase()) {
      case 'high':
        return <span className="sf-badge sf-badge--danger">Tinggi (Harian)</span>;
      case 'medium':
        return <span className="sf-badge sf-badge--warning">Sedang</span>;
      case 'low':
        return <span className="sf-badge sf-badge--success">Rendah (Tahan Lama)</span>;
      default:
        return <span className="sf-badge sf-badge--neutral">{level}</span>;
    }
  };

  return (
    <div className="sf-page">
      {/* Header */}
      <div className="sf-page-header">
        <div>
          <h1 className="sf-page-title">Master Data Produk & Kategori</h1>
          <p className="sf-page-subtitle">
            Standarisasi komoditas pangan segar, klasifikasi taksonomi kategori, dan kontrol ketersediaan master platform SupplyFlow.
          </p>
        </div>

        <div className="sf-page-header-actions">
          {activeTab === 'products' ? (
            <button
              type="button"
              className="sf-btn sf-btn--primary"
              onClick={() => {
                setSelectedProduct(null);
                setIsProductModalOpen(true);
              }}
            >
              <Plus size={16} />
              Tambah Master Produk
            </button>
          ) : (
            <button
              type="button"
              className="sf-btn sf-btn--primary"
              onClick={() => {
                setSelectedCategoryItem(null);
                setIsCategoryModalOpen(true);
              }}
            >
              <Plus size={16} />
              Tambah Kategori Baru
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="sf-tabs">
        <button
          type="button"
          className={`sf-tab-btn ${activeTab === 'products' ? 'sf-tab-btn--active' : ''}`}
          onClick={() => setActiveTab('products')}
        >
          <Package size={15} />
          Master Produk
          <span className="sf-tab-count">{meta.total || products.length}</span>
        </button>

        <button
          type="button"
          className={`sf-tab-btn ${activeTab === 'categories' ? 'sf-tab-btn--active' : ''}`}
          onClick={() => setActiveTab('categories')}
        >
          <FolderTree size={15} />
          Kategori Komoditas
          <span className="sf-tab-count">{categories.length}</span>
        </button>
      </div>

      {/* Error alert */}
      {errorMessage && (
        <div className="sf-alert-card sf-alert-card--error" role="alert">
          <div className="sf-alert-card__content">
            <div className="sf-alert-card__title">Terjadi Kesalahan</div>
            <div className="sf-alert-card__message">{errorMessage}</div>
          </div>
        </div>
      )}

      {/* Tab: Master Products */}
      {activeTab === 'products' && (
        <>
          {/* Toolbar */}
          <div className="sf-toolbar">
            <div className="sf-toolbar-left">
              <form onSubmit={handleSearchSubmit} className="sf-search-box">
                <Search size={16} className="sf-search-icon" />
                <input
                  type="text"
                  className="sf-search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama komoditas master..."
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
                value={selectedActive}
                onChange={(e) => {
                  setSelectedActive(e.target.value);
                  setCurrentPage(1);
                }}
              >
                <option value="">Semua Status</option>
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
                Reset
              </button>
              <button
                type="button"
                className="sf-btn sf-btn--secondary sf-btn--sm"
                onClick={() => fetchProducts(currentPage)}
                disabled={isLoading}
              >
                <RefreshCw size={14} className={isLoading ? 'sf-btn-spinner' : ''} />
                Segarkan
              </button>
            </div>
          </div>

          {/* Table */}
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
                <div className="sf-empty-state__title">Tidak ada master produk ditemukan</div>
                <p className="sf-empty-state__desc">
                  Tidak ada komoditas yang sesuai dengan kata kunci atau filter pencarian.
                </p>
              </div>
            ) : (
              <>
                <div className="sf-table-wrapper">
                  <table className="sf-table">
                    <thead>
                      <tr>
                        <th style={{ width: '60px' }}>ID</th>
                        <th style={{ width: '72px', textAlign: 'center' }}>Foto</th>
                        <th>Nama Komoditas</th>
                        <th>Kategori</th>
                        <th>Satuan Standar</th>
                        <th>Ketahanan</th>
                        <th style={{ textAlign: 'center' }}>Mitra Pasokan</th>
                        <th>Status</th>
                        <th style={{ textAlign: 'center' }}>Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {products.map((prod) => (
                        <tr key={prod.id}>
                          <td style={{ color: 'var(--sf-text-muted)', fontFamily: 'monospace' }}>
                            #{prod.id}
                          </td>
                          <td style={{ textAlign: 'center', padding: '6px 8px' }}>
                            <CommodityImage
                              src={prod.image_url}
                              alt={prod.name}
                              categorySlug={prod.category_slug}
                              categoryName={prod.category_name}
                              size={54}
                            />
                          </td>
                          <td>
                            <div style={{ fontWeight: 600 }}>{prod.name}</div>
                            {prod.description && (
                              <div
                                style={{
                                  fontSize: '11px',
                                  color: 'var(--sf-text-muted)',
                                  maxWidth: '280px',
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                }}
                              >
                                {prod.description}
                              </div>
                            )}
                          </td>
                          <td style={{ color: 'var(--sf-text-secondary)', fontSize: '12px' }}>
                            {prod.category_name || '—'}
                          </td>
                          <td style={{ fontWeight: 500 }}>{prod.default_unit}</td>
                          <td>{renderPerishabilityBadge(prod.perishability)}</td>
                          <td style={{ textAlign: 'center' }}>
                            <span className="sf-section-count">
                              {prod.supplier_products_count ?? 0} supplier
                            </span>
                          </td>
                          <td>
                            <span
                              className={`sf-badge ${
                                prod.is_active ? 'sf-badge--active' : 'sf-badge--inactive'
                              }`}
                            >
                              {prod.is_active ? 'Aktif' : 'Nonaktif'}
                            </span>
                          </td>
                          <td>
                            <div className="sf-btn-group" style={{ justifyContent: 'center' }}>
                              <button
                                type="button"
                                className="sf-btn sf-btn--secondary sf-btn--sm"
                                onClick={() => {
                                  setSelectedProduct(prod);
                                  setIsProductModalOpen(true);
                                }}
                                title="Ubah Data Master Produk"
                              >
                                <Edit2 size={13} />
                                Edit
                              </button>
                              <button
                                type="button"
                                className="sf-btn sf-btn--ghost sf-btn--sm"
                                onClick={() => handleDeleteProduct(prod)}
                                title="Hapus Master Produk"
                                style={{ color: 'var(--sf-error-text)' }}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <Pagination
                  meta={meta}
                  onPageChange={(page) => setCurrentPage(page)}
                  isLoading={isLoading}
                />
              </>
            )}
          </div>
        </>
      )}

      {/* Tab: Categories */}
      {activeTab === 'categories' && (
        <div className="sf-table-card">
          <div className="sf-table-wrapper">
            <table className="sf-table">
              <thead>
                <tr>
                  <th style={{ width: '60px' }}>ID</th>
                  <th>Nama Kategori</th>
                  <th>Slug URL</th>
                  <th>Icon Indikator</th>
                  <th style={{ textAlign: 'center' }}>Jumlah Produk Master</th>
                  <th>Deskripsi Singkat</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'center' }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((cat) => (
                  <tr key={cat.id}>
                    <td style={{ color: 'var(--sf-text-muted)', fontFamily: 'monospace' }}>
                      #{cat.id}
                    </td>
                    <td style={{ fontWeight: 600 }}>{cat.name}</td>
                    <td style={{ fontFamily: 'monospace', fontSize: '11.5px', color: 'var(--sf-text-secondary)' }}>
                      {cat.slug}
                    </td>
                    <td style={{ color: 'var(--sf-primary)', fontWeight: 500 }}>
                      {cat.icon || '—'}
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <span className="sf-section-count">{cat.products_count ?? 0} produk</span>
                    </td>
                    <td style={{ fontSize: '12px', color: 'var(--sf-text-secondary)', maxWidth: '300px' }}>
                      {cat.description || '—'}
                    </td>
                    <td>
                      <span
                        className={`sf-badge ${
                          cat.is_active ? 'sf-badge--active' : 'sf-badge--inactive'
                        }`}
                      >
                        {cat.is_active ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td>
                      <div className="sf-btn-group" style={{ justifyContent: 'center' }}>
                        <button
                          type="button"
                          className="sf-btn sf-btn--secondary sf-btn--sm"
                          onClick={() => {
                            setSelectedCategoryItem(cat);
                            setIsCategoryModalOpen(true);
                          }}
                          title="Ubah Kategori"
                        >
                          <Edit2 size={13} />
                          Edit
                        </button>
                        <button
                          type="button"
                          className="sf-btn sf-btn--ghost sf-btn--sm"
                          onClick={() => handleDeleteCategory(cat)}
                          title="Hapus Kategori"
                          style={{ color: 'var(--sf-error-text)' }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Master Product Modal */}
      <AdminMasterProductModal
        product={selectedProduct}
        categories={categories}
        isOpen={isProductModalOpen}
        onClose={() => {
          setIsProductModalOpen(false);
          setSelectedProduct(null);
        }}
        onSuccess={() => fetchProducts(currentPage)}
      />

      {/* Category Modal */}
      <AdminCategoryModal
        category={selectedCategoryItem}
        isOpen={isCategoryModalOpen}
        onClose={() => {
          setIsCategoryModalOpen(false);
          setSelectedCategoryItem(null);
        }}
        onSuccess={() => fetchCategories()}
      />
    </div>
  );
}

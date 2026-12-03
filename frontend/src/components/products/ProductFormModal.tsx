import React, { useEffect, useState } from 'react';
import Modal from '../common/Modal';
import CommodityImage from '../catalog/CommodityImage';
import apiClient from '../../lib/apiClient';
import { formatCurrency } from '../../lib/formatters';
import type { Category, MasterProduct } from '../../types/product';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function ProductFormModal({ isOpen, onClose, onSuccess }: Props) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [masterProducts, setMasterProducts] = useState<MasterProduct[]>([]);
  const [isLoadingOptions, setIsLoadingOptions] = useState(false);

  // Form mode: 'select_existing' or 'create_new'
  const [formMode, setFormMode] = useState<'select_existing' | 'create_new'>('select_existing');

  // Fields
  const [selectedProductId, setSelectedProductId] = useState<number | ''>('');
  const [newProductName, setNewProductName] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | ''>('');
  const [sku, setSku] = useState('');
  const [unitPrice, setUnitPrice] = useState<number | ''>('');
  const [unit, setUnit] = useState('Kg');
  const [stockUnit, setStockUnit] = useState('Kg');
  const [physicalStock, setPhysicalStock] = useState<number | ''>(10);
  const [minimumStock, setMinimumStock] = useState<number | ''>(5);
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      fetchOptions();
      // Reset form
      setFormMode('select_existing');
      setSelectedProductId('');
      setNewProductName('');
      setSelectedCategoryId('');
      setSku('');
      setUnitPrice('');
      setUnit('Kg');
      setStockUnit('Kg');
      setPhysicalStock(10);
      setMinimumStock(5);
      setDescription('');
      setErrorMessage(null);
    }
  }, [isOpen]);

  const fetchOptions = async () => {
    try {
      setIsLoadingOptions(true);
      const [resProd, resCat] = await Promise.all([
        apiClient.get('/master-products', { params: { per_page: 300, is_active: true } }),
        apiClient.get('/catalog/categories'),
      ]);
      setMasterProducts(resProd.data.data || []);
      setCategories(resCat.data.data || []);
    } catch {
      // Ignore
    } finally {
      setIsLoadingOptions(false);
    }
  };

  const handleProductChange = (productId: number) => {
    setSelectedProductId(productId);
    const chosen = masterProducts.find((p) => p.id === productId);
    if (chosen) {
      setUnit(chosen.default_unit || 'Kg');
      setStockUnit(chosen.default_unit || 'Kg');
      if (!sku) {
        setSku(`WGU-${String(productId).padStart(3, '0')}`);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (formMode === 'select_existing' && !selectedProductId) {
      setErrorMessage('Pilih produk master atau beralih ke mode tambah nama baru.');
      return;
    }

    if (formMode === 'create_new' && (!newProductName.trim() || !selectedCategoryId)) {
      setErrorMessage('Nama barang dan kategori wajib diisi untuk produk baru.');
      return;
    }

    if (!sku.trim()) {
      setErrorMessage('Kode barang / SKU wajib diisi.');
      return;
    }

    if (!unitPrice || Number(unitPrice) < 1) {
      setErrorMessage('Harga jual minimal Rp 1.');
      return;
    }

    if (physicalStock === '' || Number(physicalStock) < 0) {
      setErrorMessage('Stok fisik tidak boleh bernilai negatif.');
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMessage(null);

      const payload: Record<string, any> = {
        sku: sku.trim(),
        unit_price: Number(unitPrice),
        unit: unit.trim(),
        stock_unit: stockUnit.trim() || unit.trim(),
        physical_stock: Number(physicalStock),
        minimum_stock: minimumStock !== '' ? Number(minimumStock) : 5,
        description: description.trim() || undefined,
        is_active: true,
      };

      if (formMode === 'select_existing') {
        payload.product_id = Number(selectedProductId);
      } else {
        payload.name = newProductName.trim();
        payload.category_id = Number(selectedCategoryId);
      }

      await apiClient.post('/admin/catalog-products', payload);

      onSuccess();
      onClose();
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Gagal menambahkan produk ke katalog.';
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Tambah Produk Baru"
      size="lg"
      footer={
        <>
          <button
            type="button"
            className="sf-btn sf-btn--secondary"
            onClick={onClose}
            disabled={isSubmitting}
          >
            Batal
          </button>
          <button
            type="button"
            className="sf-btn sf-btn--primary"
            onClick={handleSubmit}
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <>
                <span className="sf-btn-spinner" aria-hidden="true" />
                Menyimpan...
              </>
            ) : (
              'Simpan Produk'
            )}
          </button>
        </>
      }
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {errorMessage && (
          <div className="sf-login-error" role="alert">
            {errorMessage}
          </div>
        )}

        {/* Mode Selector */}
        <div style={{ display: 'flex', gap: 8, padding: '4px', background: '#f1f5f9', borderRadius: 8 }}>
          <button
            type="button"
            className={`sf-btn sf-btn--sm ${formMode === 'select_existing' ? 'sf-btn--primary' : 'sf-btn--secondary'}`}
            style={{ flex: 1, border: 'none' }}
            onClick={() => setFormMode('select_existing')}
          >
            Pilih dari Master Komoditas
          </button>
          <button
            type="button"
            className={`sf-btn sf-btn--sm ${formMode === 'create_new' ? 'sf-btn--primary' : 'sf-btn--secondary'}`}
            style={{ flex: 1, border: 'none' }}
            onClick={() => setFormMode('create_new')}
          >
            Input Komoditas Baru
          </button>
        </div>

        {formMode === 'select_existing' ? (
          <div className="sf-form-group">
            <label className="sf-form-label sf-form-label-required" htmlFor="master_product_select">
              Pilih Master Komoditas
            </label>
            <select
              id="master_product_select"
              className="sf-form-select"
              value={selectedProductId}
              onChange={(e) => handleProductChange(Number(e.target.value))}
              required
              disabled={isLoadingOptions || isSubmitting}
            >
              <option value="">
                {isLoadingOptions ? '-- Memuat master produk... --' : '-- Pilih Produk dari Master --'}
              </option>
              {masterProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} [{p.category_name || 'Umum'}] — Satuan: {p.default_unit}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="sf-form-grid">
            <div className="sf-form-group">
              <label className="sf-form-label sf-form-label-required" htmlFor="new_prod_name">
                Nama Barang
              </label>
              <input
                id="new_prod_name"
                type="text"
                className="sf-form-input"
                value={newProductName}
                onChange={(e) => setNewProductName(e.target.value)}
                placeholder="Contoh: Jeruk Medan Manis"
                required
                disabled={isSubmitting}
              />
            </div>
            <div className="sf-form-group">
              <label className="sf-form-label sf-form-label-required" htmlFor="new_prod_cat">
                Kategori
              </label>
              <select
                id="new_prod_cat"
                className="sf-form-select"
                value={selectedCategoryId}
                onChange={(e) => setSelectedCategoryId(Number(e.target.value))}
                required
                disabled={isSubmitting}
              >
                <option value="">-- Pilih Kategori --</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {formMode === 'select_existing' && selectedProductId && (() => {
          const chosen = masterProducts.find((p) => p.id === Number(selectedProductId));
          if (!chosen) return null;
          return (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 14,
                padding: '10px 14px',
                background: '#f8fafc',
                borderRadius: 8,
                border: '1px solid var(--sf-border)',
              }}
            >
              <CommodityImage
                src={chosen.image_url}
                alt={chosen.name}
                categorySlug={chosen.category_slug}
                categoryName={chosen.category_name}
                size={70}
              />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--sf-text-primary)' }}>
                  {chosen.name}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--sf-text-secondary)', marginTop: 2 }}>
                  Kategori: {chosen.category_name || 'Umum'} • Satuan Standar: {chosen.default_unit}
                </div>
              </div>
            </div>
          );
        })()}

        <div className="sf-form-grid">
          <div className="sf-form-group">
            <label className="sf-form-label sf-form-label-required" htmlFor="add_sku">
              Kode Barang (SKU Unik)
            </label>
            <input
              id="add_sku"
              type="text"
              className="sf-form-input"
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              placeholder="Contoh: BV.A.00003 atau WGU-180"
              required
              disabled={isSubmitting}
            />
          </div>

          <div className="sf-form-group">
            <label className="sf-form-label sf-form-label-required" htmlFor="add_unit_price">
              Harga Jual (Rp)
            </label>
            <input
              id="add_unit_price"
              type="number"
              min="1"
              step="100"
              className="sf-form-input"
              value={unitPrice}
              onChange={(e) => setUnitPrice(e.target.value === '' ? '' : Number(e.target.value))}
              placeholder="Contoh: 45000"
              required
              disabled={isSubmitting}
            />
            {unitPrice !== '' && Number(unitPrice) > 0 && (
              <div className="sf-form-help">Format: {formatCurrency(Number(unitPrice))}</div>
            )}
          </div>

          <div className="sf-form-group">
            <label className="sf-form-label sf-form-label-required" htmlFor="add_unit">
              Satuan
            </label>
            <input
              id="add_unit"
              type="text"
              className="sf-form-input"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="Kg, Ikat, Pcs, Roll, Pack"
              required
              disabled={isSubmitting}
            />
          </div>

          <div className="sf-form-group">
            <label className="sf-form-label" htmlFor="add_stock_unit">
              Satuan Stok Gudang
            </label>
            <input
              id="add_stock_unit"
              type="text"
              className="sf-form-input"
              value={stockUnit}
              onChange={(e) => setStockUnit(e.target.value)}
              placeholder="Kg"
              disabled={isSubmitting}
            />
          </div>

          <div className="sf-form-group">
            <label className="sf-form-label sf-form-label-required" htmlFor="add_physical_stock">
              Stok Fisik Awal
            </label>
            <input
              id="add_physical_stock"
              type="number"
              min="0"
              step="0.5"
              className="sf-form-input"
              value={physicalStock}
              onChange={(e) => setPhysicalStock(e.target.value === '' ? '' : Number(e.target.value))}
              required
              disabled={isSubmitting}
            />
          </div>

          <div className="sf-form-group">
            <label className="sf-form-label" htmlFor="add_min_stock">
              Batas Minimum Stok (Peringatan)
            </label>
            <input
              id="add_min_stock"
              type="number"
              min="0"
              step="0.5"
              className="sf-form-input"
              value={minimumStock}
              onChange={(e) => setMinimumStock(e.target.value === '' ? '' : Number(e.target.value))}
              disabled={isSubmitting}
            />
          </div>

          <div className="sf-form-group sf-form-full">
            <label className="sf-form-label" htmlFor="add_description">
              Keterangan / Catatan Mutu
            </label>
            <textarea
              id="add_description"
              className="sf-form-textarea"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Contoh: Pasokan segar harian grade A..."
              rows={2}
              disabled={isSubmitting}
            />
          </div>
        </div>
      </form>
    </Modal>
  );
}


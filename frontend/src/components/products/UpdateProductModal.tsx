import React, { useState } from 'react';
import Modal from '../common/Modal';
import CommodityImage from '../catalog/CommodityImage';
import apiClient from '../../lib/apiClient';
import type { SupplierProduct } from '../../types/product';

interface Props {
  product: SupplierProduct | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function UpdateProductModal({
  product,
  isOpen,
  onClose,
  onSuccess,
}: Props) {
  const [name, setName] = useState(product?.name ?? '');
  const [unit, setUnit] = useState(product?.unit ?? 'Kg');
  const [stockUnit, setStockUnit] = useState(product?.stock_unit ?? 'Kg');
  const [minimumStock, setMinimumStock] = useState<number | ''>(product?.minimum_stock ?? 5);
  const [perishability, setPerishability] = useState(product?.perishability ?? 'medium');
  const [description, setDescription] = useState(product?.description ?? '');
  const [isActive, setIsActive] = useState(product?.is_active ?? true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  React.useEffect(() => {
    if (product) {
      setName(product.name);
      setUnit(product.unit);
      setStockUnit(product.stock_unit || product.unit);
      setMinimumStock(product.minimum_stock);
      setPerishability(product.perishability || 'medium');
      setDescription(product.description || '');
      setIsActive(product.is_active);
      setErrorMessage(null);
    }
  }, [product]);

  if (!product) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMessage('Nama barang wajib diisi.');
      return;
    }
    if (!unit.trim()) {
      setErrorMessage('Satuan produk wajib diisi.');
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMessage(null);

      await apiClient.put(`/admin/catalog-products/${product.id}`, {
        name: name.trim(),
        unit: unit.trim(),
        stock_unit: stockUnit.trim() || unit.trim(),
        minimum_stock: minimumStock !== '' ? Number(minimumStock) : 5,
        perishability,
        description: description.trim() || null,
        is_active: isActive,
      });

      onSuccess();
      onClose();
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Gagal memperbarui data produk.';
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Ubah Data Produk"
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
              'Simpan Perubahan'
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

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            padding: '12px 14px',
            background: '#f8fafc',
            borderRadius: 8,
            border: '1px solid var(--sf-border)',
          }}
        >
          <CommodityImage
            src={product.image_url}
            alt={product.name}
            categorySlug={product.category_slug}
            categoryName={product.category_name}
            size={76}
          />
          <div style={{ minWidth: 0, flex: 1 }}>
            <h4
              style={{
                margin: '0 0 4px',
                fontSize: 15,
                fontWeight: 700,
                color: 'var(--sf-text-primary)',
              }}
            >
              {product.name}
            </h4>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <span className="sf-table-sku">{product.sku}</span>
              {product.category_name && (
                <span className="sf-commodity-card-cat-badge">{product.category_name}</span>
              )}
            </div>
          </div>
        </div>

        <div className="sf-form-group">
          <label className="sf-form-label sf-form-label-required" htmlFor="edit_prod_name">
            Nama Komoditas / Barang
          </label>
          <input
            id="edit_prod_name"
            type="text"
            className="sf-form-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            disabled={isSubmitting}
          />
        </div>

        <div className="sf-form-grid">
          <div className="sf-form-group">
            <label className="sf-form-label sf-form-label-required" htmlFor="edit_unit">
              Satuan Jual Restoran
            </label>
            <input
              id="edit_unit"
              type="text"
              className="sf-form-input"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="Kg, Ikat, Pcs, Roll"
              required
              disabled={isSubmitting}
            />
          </div>

          <div className="sf-form-group">
            <label className="sf-form-label" htmlFor="edit_stock_unit">
              Satuan Stok Gudang
            </label>
            <input
              id="edit_stock_unit"
              type="text"
              className="sf-form-input"
              value={stockUnit}
              onChange={(e) => setStockUnit(e.target.value)}
              placeholder="Kg"
              disabled={isSubmitting}
            />
          </div>

          <div className="sf-form-group">
            <label className="sf-form-label" htmlFor="edit_min_stock">
              Batas Minimum Stok (Alert)
            </label>
            <input
              id="edit_min_stock"
              type="number"
              min="0"
              step="0.5"
              className="sf-form-input"
              value={minimumStock}
              onChange={(e) => setMinimumStock(e.target.value === '' ? '' : Number(e.target.value))}
              disabled={isSubmitting}
            />
          </div>

          <div className="sf-form-group">
            <label className="sf-form-label" htmlFor="edit_perishability">
              Tingkat Ketahanan Fisik
            </label>
            <select
              id="edit_perishability"
              className="sf-form-select"
              value={perishability}
              onChange={(e) => setPerishability(e.target.value)}
              disabled={isSubmitting}
            >
              <option value="high">Tinggi (Cepat Rusak / Panen Harian)</option>
              <option value="medium">Sedang (Tahan Beberapa Hari)</option>
              <option value="low">Rendah (Tahan Lama / Kering)</option>
            </select>
          </div>
        </div>

        <div className="sf-form-group">
          <label className="sf-form-label" htmlFor="edit_description">
            Deskripsi / Catatan Mutu
          </label>
          <textarea
            id="edit_description"
            className="sf-form-textarea"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            disabled={isSubmitting}
          />
        </div>

        <div className="sf-form-group">
          <label className="sf-form-label">Status Ketersediaan Produk</label>
          <div style={{ display: 'flex', gap: 16, marginTop: 4 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: '13px' }}>
              <input
                type="radio"
                name="is_active_radio"
                checked={isActive === true}
                onChange={() => setIsActive(true)}
                disabled={isSubmitting}
              />
              <span className="sf-badge sf-badge--active">Aktif (Tampil di Katalog)</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: '13px' }}>
              <input
                type="radio"
                name="is_active_radio"
                checked={isActive === false}
                onChange={() => setIsActive(false)}
                disabled={isSubmitting}
              />
              <span className="sf-badge sf-badge--inactive">Nonaktif (Disembunyikan)</span>
            </label>
          </div>
        </div>
      </form>
    </Modal>
  );
}


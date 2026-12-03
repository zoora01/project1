import React, { useState } from 'react';
import Modal from '../common/Modal';
import CommodityImage from '../catalog/CommodityImage';
import apiClient from '../../lib/apiClient';
import { formatCurrency } from '../../lib/formatters';
import type { SupplierProduct } from '../../types/product';

interface Props {
  product: SupplierProduct | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function UpdatePriceModal({ product, isOpen, onClose, onSuccess }: Props) {
  const [unitPrice, setUnitPrice] = useState<number | ''>(product?.unit_price ?? '');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  React.useEffect(() => {
    if (product) {
      setUnitPrice(product.unit_price);
      setNotes('');
      setErrorMessage(null);
    }
  }, [product]);

  if (!product) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unitPrice || Number(unitPrice) < 1) {
      setErrorMessage('Harga satuan minimal Rp 1.');
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMessage(null);

      await apiClient.put(`/admin/catalog-products/${product.id}/price`, {
        unit_price: Number(unitPrice),
        notes: notes.trim() || undefined,
      });

      onSuccess();
      onClose();
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Gagal memperbarui harga produk.';
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentPrice = product.unit_price;
  const newPriceNum = Number(unitPrice) || 0;
  const priceDiff = newPriceNum - currentPrice;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Perbarui Harga Jual Produk"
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
            disabled={isSubmitting || unitPrice === '' || unitPrice === currentPrice}
          >
            {isSubmitting ? (
              <>
                <span className="sf-btn-spinner" aria-hidden="true" />
                Menyimpan...
              </>
            ) : (
              'Simpan Perubahan Harga'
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
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 }}>
              <span className="sf-table-sku">{product.sku}</span>
              {product.category_name && (
                <span className="sf-commodity-card-cat-badge">{product.category_name}</span>
              )}
            </div>
            <div style={{ fontSize: '13px', color: 'var(--sf-text-secondary)' }}>
              Harga Saat Ini: <strong>{formatCurrency(currentPrice)}</strong> / {product.unit}
            </div>
          </div>
        </div>

        <div className="sf-form-group">
          <label className="sf-form-label sf-form-label-required" htmlFor="price_input">
            Harga Jual Baru (Rp / {product.unit})
          </label>
          <input
            id="price_input"
            type="number"
            min="1"
            step="100"
            className="sf-form-input"
            value={unitPrice}
            onChange={(e) => setUnitPrice(e.target.value === '' ? '' : Number(e.target.value))}
            placeholder={`Masukkan harga baru per ${product.unit}`}
            required
            autoFocus
            disabled={isSubmitting}
          />

          {unitPrice !== '' && unitPrice !== currentPrice && (
            <div
              style={{
                marginTop: 6,
                fontSize: '12.5px',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                color: priceDiff > 0 ? 'var(--sf-danger-text, #dc2626)' : 'var(--sf-success-text, #16a34a)',
              }}
            >
              <span>
                {priceDiff > 0 ? '▲ Kenaikan' : '▼ Penurunan'} {formatCurrency(Math.abs(priceDiff))} (
                {((priceDiff / currentPrice) * 100).toFixed(1)}%)
              </span>
            </div>
          )}
        </div>

        <div className="sf-form-group">
          <label className="sf-form-label" htmlFor="price_notes">
            Catatan Perubahan Harga (Opsional)
          </label>
          <input
            id="price_notes"
            type="text"
            className="sf-form-input"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Contoh: Penyesuaian harga pasar komoditas harian"
            disabled={isSubmitting}
          />
          <span className="sf-form-help">
            Catatan ini akan tersimpan permanen pada riwayat harga produk.
          </span>
        </div>
      </form>
    </Modal>
  );
}


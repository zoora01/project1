import React, { useState } from 'react';
import Modal from '../common/Modal';
import CommodityImage from '../catalog/CommodityImage';
import apiClient from '../../lib/apiClient';
import { formatQuantity } from '../../lib/formatters';
import type { SupplierProduct } from '../../types/product';

interface Props {
  product: SupplierProduct | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function UpdateStockModal({ product, isOpen, onClose, onSuccess }: Props) {
  const [physicalStock, setPhysicalStock] = useState<number | ''>(product?.physical_stock ?? '');
  const [minimumStock, setMinimumStock] = useState<number | ''>(product?.minimum_stock ?? '');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  React.useEffect(() => {
    if (product) {
      setPhysicalStock(product.physical_stock);
      setMinimumStock(product.minimum_stock);
      setNotes('');
      setErrorMessage(null);
    }
  }, [product]);

  if (!product) return null;

  const currentPhysical = product.physical_stock;
  const reservedStock = product.reserved_stock;
  const newPhysicalNum = physicalStock === '' ? 0 : Number(physicalStock);
  const newAvailable = Math.max(0, newPhysicalNum - reservedStock);
  const stockDiff = newPhysicalNum - currentPhysical;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (physicalStock === '' || newPhysicalNum < 0) {
      setErrorMessage('Jumlah stok fisik harus berupa angka ≥ 0.');
      return;
    }

    if (newPhysicalNum < reservedStock) {
      setErrorMessage(
        `Stok fisik baru (${newPhysicalNum} ${product.unit}) tidak boleh lebih kecil dari stok yang sedang di-reserved (${reservedStock} ${product.unit}) untuk pesanan berjalan.`
      );
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMessage(null);

      await apiClient.put(`/admin/catalog-products/${product.id}/stock`, {
        physical_stock: newPhysicalNum,
        minimum_stock: minimumStock !== '' ? Number(minimumStock) : undefined,
        notes: notes.trim() || undefined,
      });

      onSuccess();
      onClose();
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Gagal memperbarui stok produk.';
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Penyesuaian Stok Gudang Fisik"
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
            disabled={isSubmitting || physicalStock === ''}
          >
            {isSubmitting ? (
              <>
                <span className="sf-btn-spinner" aria-hidden="true" />
                Menyimpan...
              </>
            ) : (
              'Simpan Perubahan Stok'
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
            <div style={{ fontSize: '12.5px', color: 'var(--sf-text-secondary)' }}>
              Stok Fisik Saat Ini: <strong>{formatQuantity(currentPhysical)} {product.stock_unit || product.unit}</strong> • Sedang Dipesan (Hold): <strong>{formatQuantity(reservedStock)}</strong> • Tersedia: <strong style={{ color: 'var(--sf-primary)' }}>{formatQuantity(product.available_stock)}</strong>
            </div>
          </div>
        </div>

        <div className="sf-form-grid">
          <div className="sf-form-group">
            <label className="sf-form-label sf-form-label-required" htmlFor="physical_stock_input">
              Stok Fisik Baru ({product.stock_unit || product.unit})
            </label>
            <input
              id="physical_stock_input"
              type="number"
              min="0"
              step="0.5"
              className="sf-form-input"
              value={physicalStock}
              onChange={(e) => setPhysicalStock(e.target.value === '' ? '' : Number(e.target.value))}
              placeholder="Contoh: 100"
              required
              autoFocus
              disabled={isSubmitting}
            />

            {physicalStock !== '' && stockDiff !== 0 && (
              <span
                style={{
                  marginTop: 4,
                  fontSize: '12px',
                  display: 'block',
                  color: stockDiff > 0 ? 'var(--sf-success-text, #16a34a)' : 'var(--sf-danger-text, #dc2626)',
                }}
              >
                {stockDiff > 0 ? `+${formatQuantity(stockDiff)} (Penambahan Stok)` : `${formatQuantity(stockDiff)} (Pengurangan Stok)`}
              </span>
            )}
          </div>

          <div className="sf-form-group">
            <label className="sf-form-label" htmlFor="min_stock_input">
              Batas Minimum Stok (Alert)
            </label>
            <input
              id="min_stock_input"
              type="number"
              min="0"
              step="0.5"
              className="sf-form-input"
              value={minimumStock}
              onChange={(e) => setMinimumStock(e.target.value === '' ? '' : Number(e.target.value))}
              placeholder="Contoh: 10"
              disabled={isSubmitting}
            />
            <span className="sf-form-help">
              Sistem akan memicu status "Stok terbatas" jika stok tersedia ≤ angka ini.
            </span>
          </div>
        </div>

        {reservedStock > 0 && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: 6,
              background: '#fef3c7',
              border: '1px solid #fde68a',
              fontSize: '12.5px',
              color: '#92400e',
            }}
          >
            <strong>Catatan Alokasi Pesanan:</strong> Ada <strong>{formatQuantity(reservedStock)} {product.stock_unit || product.unit}</strong> yang sedang dialokasikan untuk Purchase Order aktif. Setelah penyesuaian, stok tersedia untuk dipesan menjadi <strong>{formatQuantity(newAvailable)} {product.stock_unit || product.unit}</strong>.
          </div>
        )}

        <div className="sf-form-group">
          <label className="sf-form-label" htmlFor="stock_notes">
            Alasan / Catatan Penyesuaian
          </label>
          <input
            id="stock_notes"
            type="text"
            className="sf-form-input"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Contoh: Restock panen pagi dari mitra perkebunan"
            disabled={isSubmitting}
          />
        </div>
      </form>
    </Modal>
  );
}


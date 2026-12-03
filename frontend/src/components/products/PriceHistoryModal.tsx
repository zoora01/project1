import { useEffect, useState } from 'react';
import Modal from '../common/Modal';
import CommodityImage from '../catalog/CommodityImage';
import apiClient from '../../lib/apiClient';
import { formatCurrency, formatDateTime } from '../../lib/formatters';
import type { PriceHistory, SupplierProduct } from '../../types/product';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';

interface Props {
  product: SupplierProduct | null;
  isOpen: boolean;
  onClose: () => void;
}

export default function PriceHistoryModal({ product, isOpen, onClose }: Props) {
  const [histories, setHistories] = useState<PriceHistory[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && product) {
      fetchPriceHistory(product.id);
    }
  }, [isOpen, product]);

  const fetchPriceHistory = async (productId: number) => {
    try {
      setIsLoading(true);
      setErrorMessage(null);
      const res = await apiClient.get(`/admin/catalog-products/${productId}/price-history`);
      setHistories(res.data.data || []);
    } catch (err: any) {
      setErrorMessage(err.response?.data?.message || 'Gagal memuat riwayat perubahan harga.');
    } finally {
      setIsLoading(false);
    }
  };

  if (!product) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Riwayat Harga: ${product.name} (${product.sku})`}
      size="lg"
      footer={
        <button type="button" className="sf-btn sf-btn--secondary" onClick={onClose}>
          Tutup
        </button>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {/* Header summary */}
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
            <div
              style={{
                display: 'flex',
                gap: 8,
                alignItems: 'center',
                flexWrap: 'wrap',
                marginBottom: 6,
              }}
            >
              <span className="sf-table-sku">{product.sku}</span>
              {product.category_name && (
                <span className="sf-commodity-card-cat-badge">{product.category_name}</span>
              )}
            </div>
            <div style={{ fontSize: '13px', color: 'var(--sf-text-secondary)' }}>
              Harga Saat Ini:{' '}
              <strong style={{ color: 'var(--sf-primary)' }}>
                {formatCurrency(product.unit_price)}
              </strong>{' '}
              / {product.unit}
            </div>
          </div>
        </div>

        {errorMessage && (
          <div className="sf-login-error" role="alert">
            {errorMessage}
          </div>
        )}

        {isLoading ? (
          <div style={{ padding: '24px 0', textAlign: 'center' }}>
            <div className="sf-loading-spinner" style={{ margin: '0 auto 10px' }} />
            <span style={{ fontSize: '13px', color: 'var(--sf-text-muted)' }}>
              Memuat data riwayat harga...
            </span>
          </div>
        ) : histories.length === 0 ? (
          <div className="sf-empty-state-card">
            <div className="sf-empty-state__title">Belum ada catatan riwayat harga</div>
            <div className="sf-empty-state__desc">
              Perubahan harga jual produk akan otomatis tercatat setiap kali Admin mengubah harga.
            </div>
          </div>
        ) : (
          <div className="sf-table-wrapper" style={{ maxHeight: '380px' }}>
            <table className="sf-table">
              <thead>
                <tr>
                  <th>Waktu Perubahan</th>
                  <th style={{ textAlign: 'right' }}>Harga Lama</th>
                  <th style={{ textAlign: 'right' }}>Harga Baru</th>
                  <th style={{ textAlign: 'center' }}>Selisih</th>
                  <th>Catatan / Alasan</th>
                  <th>Diubah Oleh</th>
                </tr>
              </thead>
              <tbody>
                {histories.map((h) => {
                  const isUp = h.difference > 0;
                  const isDown = h.difference < 0;
                  const isInitial = h.old_price === 0;

                  return (
                    <tr key={h.id}>
                      <td
                        style={{
                          fontSize: '12px',
                          color: 'var(--sf-text-secondary)',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {h.created_at_formatted || formatDateTime(h.created_at)}
                      </td>
                      <td
                        className="sf-table-amount"
                        style={{ textAlign: 'right', color: 'var(--sf-text-muted)' }}
                      >
                        {isInitial ? '—' : formatCurrency(h.old_price)}
                      </td>
                      <td
                        className="sf-table-amount"
                        style={{ textAlign: 'right', fontWeight: 600 }}
                      >
                        {formatCurrency(h.new_price)}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        {isInitial ? (
                          <span className="sf-badge sf-badge--neutral">Harga Awal</span>
                        ) : isUp ? (
                          <span
                            className="sf-badge sf-badge--danger"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 2,
                            }}
                          >
                            <ArrowUpRight size={12} />
                            +{formatCurrency(h.difference)} ({h.percentage_change}%)
                          </span>
                        ) : isDown ? (
                          <span
                            className="sf-badge sf-badge--success"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 2,
                            }}
                          >
                            <ArrowDownRight size={12} />
                            {formatCurrency(h.difference)} ({h.percentage_change}%)
                          </span>
                        ) : (
                          <span className="sf-badge sf-badge--neutral">Tetap</span>
                        )}
                      </td>
                      <td style={{ fontSize: '12px', maxWidth: '220px' }}>
                        {h.notes || '—'}
                      </td>
                      <td
                        style={{
                          fontSize: '12px',
                          color: 'var(--sf-text-secondary)',
                        }}
                      >
                        {h.changed_by_name || 'Admin'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Modal>
  );
}


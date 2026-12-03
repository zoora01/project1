import { useEffect, useState } from 'react';
import Modal from '../common/Modal';
import CommodityImage from '../catalog/CommodityImage';
import apiClient from '../../lib/apiClient';
import { formatDateTime, formatQuantity } from '../../lib/formatters';
import type { InventoryLog, SupplierProduct } from '../../types/product';

interface Props {
  product: SupplierProduct | null;
  isOpen: boolean;
  onClose: () => void;
}

export default function InventoryLogsModal({ product, isOpen, onClose }: Props) {
  const [logs, setLogs] = useState<InventoryLog[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && product) {
      fetchLogs(product.id);
    }
  }, [isOpen, product]);

  const fetchLogs = async (productId: number) => {
    try {
      setIsLoading(true);
      setErrorMessage(null);
      const res = await apiClient.get(`/admin/catalog-products/${productId}/logs`);
      setLogs(res.data.data || []);
    } catch (err: any) {
      setErrorMessage(err.response?.data?.message || 'Gagal memuat riwayat mutasi stok.');
    } finally {
      setIsLoading(false);
    }
  };

  if (!product) return null;

  const renderBadge = (type: string) => {
    switch (type) {
      case 'RESTOCK':
        return <span className="sf-badge sf-badge--success">Restock Gudang</span>;
      case 'SHIPMENT_OUT':
        return <span className="sf-badge sf-badge--info">Pengiriman PO</span>;
      case 'MANUAL_ADJUSTMENT':
        return <span className="sf-badge sf-badge--warning">Penyesuaian Fisik</span>;
      case 'RESERVED':
        return <span className="sf-badge sf-badge--primary">Alokasi Order</span>;
      case 'RELEASE_RESERVED':
        return <span className="sf-badge sf-badge--neutral">Lepas Alokasi</span>;
      default:
        return <span className="sf-badge sf-badge--neutral">{type}</span>;
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Riwayat Mutasi Stok: ${product.name} (${product.sku})`}
      size="lg"
      footer={
        <button type="button" className="sf-btn sf-btn--secondary" onClick={onClose}>
          Tutup
        </button>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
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
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 6 }}>
              <span className="sf-table-sku">{product.sku}</span>
              {product.category_name && (
                <span className="sf-commodity-card-cat-badge">{product.category_name}</span>
              )}
            </div>
            <div style={{ fontSize: '12.5px', color: 'var(--sf-text-secondary)' }}>
              Stok Fisik: <strong>{formatQuantity(product.physical_stock)} {product.stock_unit || product.unit}</strong> • Tersedia:{' '}
              <strong style={{ color: 'var(--sf-primary)' }}>
                {formatQuantity(product.available_stock)} {product.stock_unit || product.unit}
              </strong>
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
              Memuat log mutasi stok...
            </span>
          </div>
        ) : logs.length === 0 ? (
          <div className="sf-empty-state-card">
            <div className="sf-empty-state__title">Belum ada riwayat mutasi</div>
            <div className="sf-empty-state__desc">
              Log mutasi akan tercatat otomatis saat ada penyesuaian stok atau pengiriman pesanan barang.
            </div>
          </div>
        ) : (
          <div className="sf-table-wrapper" style={{ maxHeight: '380px' }}>
            <table className="sf-table">
              <thead>
                <tr>
                  <th>Waktu</th>
                  <th>Jenis Transaksi</th>
                  <th style={{ textAlign: 'right' }}>Perubahan</th>
                  <th style={{ textAlign: 'right' }}>Stok Fisik</th>
                  <th>Referensi</th>
                  <th>Catatan</th>
                  <th>Pencatat</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => {
                  const qtyChange = log.quantity_change;
                  const isPositive = qtyChange > 0;
                  return (
                    <tr key={log.id}>
                      <td style={{ fontSize: '11.5px', color: 'var(--sf-text-secondary)', whiteSpace: 'nowrap' }}>
                        {formatDateTime(log.created_at)}
                      </td>
                      <td>{renderBadge(log.transaction_type)}</td>
                      <td
                        className="sf-table-num"
                        style={{
                          textAlign: 'right',
                          fontWeight: 600,
                          color: isPositive ? 'var(--sf-success-text)' : 'var(--sf-error-text)',
                        }}
                      >
                        {isPositive ? `+${formatQuantity(qtyChange)}` : formatQuantity(qtyChange)}
                      </td>
                      <td className="sf-table-num" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        {formatQuantity(log.physical_stock_before)} → {formatQuantity(log.physical_stock_after)}
                      </td>
                      <td style={{ fontFamily: 'monospace', fontSize: '11px', color: 'var(--sf-text-secondary)' }}>
                        {log.reference_number || '—'}
                      </td>
                      <td style={{ fontSize: '12px', maxWidth: '200px' }}>
                        {log.notes || '—'}
                      </td>
                      <td style={{ fontSize: '11.5px', color: 'var(--sf-text-secondary)' }}>
                        {log.created_by_name || 'Admin'}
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


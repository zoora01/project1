import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  FileText,
  MapPin,
  Package,
  Truck,
  UserCheck,
} from 'lucide-react';
import Modal from '../common/Modal';
import Button from '../common/Button';
import StatusBadge from '../common/StatusBadge';
import apiClient from '../../lib/apiClient';
import {
  formatCurrency,
  formatDate,
  formatQuantity,
  getGoodsReceiptConditionInfo,
} from '../../lib/formatters';
import type { GoodsReceipt } from '../../types/goodsReceipt';

interface GoodsReceiptDetailModalProps {
  receipt: GoodsReceipt | null;
  isOpen: boolean;
  onClose: () => void;
}

export default function GoodsReceiptDetailModal({
  receipt,
  isOpen,
  onClose,
}: GoodsReceiptDetailModalProps) {
  const [detailReceipt, setDetailReceipt] = useState<GoodsReceipt | null>(receipt);
  const [loadingDetail, setLoadingDetail] = useState(false);

  useEffect(() => {
    setDetailReceipt(receipt);
    if (isOpen && receipt && (!receipt.items || receipt.items.length === 0)) {
      setLoadingDetail(true);
      apiClient
        .get(`/goods-receipts/${receipt.id}`)
        .then((res) => {
          if (res.data?.data) {
            setDetailReceipt(res.data.data);
          }
        })
        .catch(() => {})
        .finally(() => setLoadingDetail(false));
    }
  }, [isOpen, receipt]);

  if (!detailReceipt) return null;

  const condInfo = getGoodsReceiptConditionInfo(detailReceipt.overall_condition);
  const items = detailReceipt.items ?? [];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Detail Penerimaan Barang — ${detailReceipt.gr_number}`}
      size="lg"
      footer={
        <Button variant="secondary" size="sm" onClick={onClose}>
          Tutup
        </Button>
      }
    >
      {/* Header Info Banner */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          padding: '1rem',
          borderRadius: '0.75rem',
          background:
            detailReceipt.overall_condition === 'GOOD'
              ? 'rgba(16, 185, 129, 0.08)'
              : 'rgba(245, 158, 11, 0.08)',
          border: `1px solid ${
            detailReceipt.overall_condition === 'GOOD'
              ? 'rgba(16, 185, 129, 0.28)'
              : 'rgba(245, 158, 11, 0.28)'
          }`,
        }}
      >
        <div>
          <span
            style={{
              fontSize: '0.72rem',
              color: 'var(--sf-text-muted)',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              fontWeight: 600,
              display: 'block',
              marginBottom: 2,
            }}
          >
            Nomor Penerimaan (GR)
          </span>
          <div style={{ fontSize: '1.2rem', fontWeight: 700, fontFamily: 'monospace', color: 'var(--sf-text-deep)' }}>
            {detailReceipt.gr_number}
          </div>
        </div>

        <StatusBadge
          label={condInfo.label}
          variant={condInfo.variant}
        />
      </div>

      {/* Detail Metadata Grid */}
      <div className="sf-detail-grid">
        <div className="sf-detail-item">
          <span className="sf-detail-label">
            <FileText size={13} /> Nomor Purchase Order
          </span>
          <span className="sf-detail-value sf-mono">
            {detailReceipt.po_number || '—'}
          </span>
        </div>

        <div className="sf-detail-item">
          <span className="sf-detail-label">
            <Truck size={13} /> Pengiriman (Shipment)
          </span>
          <span className="sf-detail-value sf-mono">
            {detailReceipt.shipment_number || '—'}
          </span>
        </div>

        <div className="sf-detail-item">
          <span className="sf-detail-label">
            <Building2 size={13} /> Pemasok
          </span>
          <span className="sf-detail-value">
            {detailReceipt.supplier_name || 'PT Wiragati Utama'}
          </span>
        </div>

        <div className="sf-detail-item">
          <span className="sf-detail-label">
            <MapPin size={13} /> Mitra Penerima
          </span>
          <span className="sf-detail-value">{detailReceipt.restaurant_name || '—'}</span>
        </div>

        <div className="sf-detail-item">
          <span className="sf-detail-label">
            <Calendar size={13} /> Waktu Diterima
          </span>
          <span className="sf-detail-value">{formatDate(detailReceipt.received_date)}</span>
        </div>

        <div className="sf-detail-item">
          <span className="sf-detail-label">
            <UserCheck size={13} /> Diterima Oleh
          </span>
          <span className="sf-detail-value">{detailReceipt.received_by_user_name || '—'}</span>
        </div>
      </div>

      {/* Catatan Umum */}
      {detailReceipt.general_notes && (
        <div>
          <div className="sf-section-header" style={{ marginBottom: '0.5rem', fontSize: 13, fontWeight: 700 }}>
            Catatan Pemeriksaan
          </div>
          <p
            style={{
              color: 'var(--sf-text-secondary)',
              fontSize: '0.875rem',
              background: 'var(--sf-surface-well)',
              padding: '0.75rem 1rem',
              borderRadius: '0.75rem',
              border: '1px solid var(--sf-border)',
            }}
          >
            {detailReceipt.general_notes}
          </p>
        </div>
      )}

      {/* Tabel Item Goods Receipt */}
      <div>
        <div className="sf-section-header" style={{ marginBottom: '0.5rem', justifyContent: 'flex-start', gap: 8, fontSize: 14, fontWeight: 700 }}>
          <Package size={16} />
          <span>Rincian Rekonsiliasi Komoditas ({items.length} Item)</span>
        </div>
        {loadingDetail ? (
          <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--sf-text-muted)', fontSize: 13 }}>
            Memuat rincian komoditas...
          </div>
        ) : items.length === 0 ? (
          <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--sf-text-muted)', fontSize: 13, background: '#f7faf6', borderRadius: 12, border: '1px solid var(--sf-border)' }}>
            Tidak ada rincian komoditas pada penerimaan ini.
          </div>
        ) : (
          <div className="sf-table-card">
            <div className="sf-table-wrapper">
              <table className="sf-table">
                <thead>
                  <tr>
                    <th>Komoditas</th>
                    <th style={{ textAlign: 'right' }}>Dipesan</th>
                    <th style={{ textAlign: 'right' }}>Dikirim</th>
                    <th style={{ textAlign: 'right' }}>Diterima</th>
                    <th style={{ textAlign: 'right' }}>Selisih</th>
                    <th style={{ textAlign: 'right' }}>Harga Satuan</th>
                    <th style={{ textAlign: 'right' }}>Subtotal Tagihan</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => {
                    const selisih =
                      (item.received_damaged_qty || 0) + (item.received_missing_qty || 0);
                    return (
                      <tr key={item.id}>
                        <td>
                          <strong>{item.item_name}</strong>
                          {item.damage_reason && (
                            <div
                              style={{
                                fontSize: '0.75rem',
                                color: '#b45309',
                                marginTop: '0.25rem',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.25rem',
                              }}
                            >
                              <AlertTriangle size={12} /> Alasan: {item.damage_reason}
                            </div>
                          )}
                        </td>
                        <td className="sf-table-num" style={{ textAlign: 'right' }}>
                          {formatQuantity(item.ordered_qty)} {item.unit}
                        </td>
                        <td className="sf-table-num" style={{ textAlign: 'right' }}>
                          {formatQuantity(item.shipped_qty)} {item.unit}
                        </td>
                        <td
                          className="sf-table-num"
                          style={{ textAlign: 'right', color: '#065f46', fontWeight: 600 }}
                        >
                          {formatQuantity(item.received_good_qty)} {item.unit}
                        </td>
                        <td
                          className="sf-table-num"
                          style={{
                            textAlign: 'right',
                            color: selisih > 0 ? '#9f1239' : 'var(--sf-text-muted)',
                            fontWeight: selisih > 0 ? 600 : 400,
                          }}
                        >
                          {selisih > 0
                            ? `${formatQuantity(selisih)} ${item.unit}`
                            : '0'}
                          {selisih > 0 && (
                            <div style={{ fontSize: 11, color: '#9f1239', fontWeight: 400 }}>
                              {item.received_damaged_qty > 0 ? `Rusak: ${formatQuantity(item.received_damaged_qty)}` : ''}
                              {item.received_damaged_qty > 0 && item.received_missing_qty > 0 ? ' • ' : ''}
                              {item.received_missing_qty > 0 ? `Kurang: ${formatQuantity(item.received_missing_qty)}` : ''}
                            </div>
                          )}
                        </td>
                        <td className="sf-table-num" style={{ textAlign: 'right' }}>
                          {formatCurrency(item.unit_price)}
                        </td>
                        <td className="sf-table-amount" style={{ textAlign: 'right' }}>
                          {formatCurrency(item.payable_item_amount)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'right', fontWeight: 600, padding: '12px 16px' }}>
                      Total Nilai Disetujui Bayar (Hanya Barang Baik):
                    </td>
                    <td
                      className="sf-table-amount"
                      style={{
                        textAlign: 'right',
                        fontWeight: 700,
                        fontSize: '1rem',
                        color: 'var(--sf-primary)',
                        padding: '12px 16px',
                      }}
                    >
                      {formatCurrency(detailReceipt.final_payable_amount)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, fontSize: '0.75rem', color: 'var(--sf-text-muted)' }}>
        <span>
          Dicatat: {formatDate(detailReceipt.created_at)}
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <CheckCircle2 size={13} color="#059669" />
          Status PO Terkait: <strong className="sf-mono">{detailReceipt.po_status || '—'}</strong>
        </span>
      </div>
    </Modal>
  );
}

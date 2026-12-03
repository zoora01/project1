import {
  ArrowRightLeft,
  Box,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  MapPin,
  Package,
  Truck,
  X,
} from 'lucide-react';
import Modal from '../common/Modal';
import { formatCurrency, formatDateTime, formatQuantity, getShipmentStatusInfo } from '../../lib/formatters';
import type { Shipment } from '../../types/shipment';

interface Props {
  shipment: Shipment | null;
  isOpen: boolean;
  onClose: () => void;
  canManage: boolean; // supplier/admin can dispatch/arrive
  onDispatch?: (id: number) => void;
  onArrive?: (id: number) => void;
  dispatching?: boolean;
  arriving?: boolean;
}

export default function ShipmentDetailModal({
  shipment,
  isOpen,
  onClose,
  canManage,
  onDispatch,
  onArrive,
  dispatching = false,
  arriving = false,
}: Props) {
  if (!shipment) return null;

  const statusInfo = getShipmentStatusInfo(shipment.status);
  const items = shipment.items ?? [];
  const totalValue = items.reduce((sum, i) => sum + (i.subtotal_price || 0), 0);
  const totalShippedQty = items.reduce((sum, i) => sum + (i.shipped_quantity || 0), 0);

  const canDispatch = canManage && shipment.status === 'PREPARING';
  const canArrive = canManage && shipment.status === 'IN_TRANSIT';

  const footer = (
    <div style={{ display: 'flex', gap: '0.625rem', justifyContent: 'flex-end', flexWrap: 'wrap', width: '100%' }}>
      {canDispatch && (
        <button
          type="button"
          className="sf-btn sf-btn-primary"
          onClick={() => onDispatch?.(shipment.id)}
          disabled={dispatching}
          title="Tandai pengiriman sedang dalam perjalanan"
        >
          <Truck size={15} />
          {dispatching ? 'Memberangkatkan...' : 'Berangkatkan (IN_TRANSIT)'}
        </button>
      )}
      {canArrive && (
        <button
          type="button"
          className="sf-btn sf-btn-success"
          onClick={() => onArrive?.(shipment.id)}
          disabled={arriving}
          title="Tandai pengiriman telah tiba"
        >
          <CheckCircle2 size={15} />
          {arriving ? 'Memproses...' : 'Tiba di Lokasi (ARRIVED)'}
        </button>
      )}
      <button type="button" className="sf-btn sf-btn-ghost" onClick={onClose}>
        <X size={15} /> Tutup
      </button>
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Detail Pengiriman: ${shipment.shipment_number}`}
      size="xl"
      footer={footer}
    >
      {/* Header Info Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '0.75rem',
          padding: '0.875rem',
          backgroundColor: '#fafbfc',
          border: '1px solid var(--sf-border)',
          borderRadius: 'var(--sf-radius)',
        }}
      >
        <div>
          <span style={{ fontSize: '11px', color: 'var(--sf-text-muted)', display: 'block', textTransform: 'uppercase', fontWeight: 600, letterSpacing: '0.5px' }}>
            No. Pengiriman & Status
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px', flexWrap: 'wrap' }}>
            <span className="sf-mono" style={{ fontWeight: 700, fontSize: '14px', color: 'var(--sf-primary)' }}>
              {shipment.shipment_number}
            </span>
            <span className={`sf-badge sf-badge-${statusInfo.variant}`} style={{ fontSize: '11px' }}>
              {statusInfo.label}
            </span>
          </div>
        </div>

        <div>
          <span style={{ fontSize: '11px', color: 'var(--sf-text-muted)', display: 'block', textTransform: 'uppercase', fontWeight: 600, letterSpacing: '0.5px' }}>
            Referensi PO
          </span>
          <span className="sf-mono" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', marginTop: '4px', fontWeight: 600, fontSize: '13px', color: 'var(--sf-text-primary)' }}>
            <FileText size={13} style={{ color: 'var(--sf-text-muted)' }} />
            {shipment.purchase_order_number || '—'}
          </span>
        </div>

        <div>
          <span style={{ fontSize: '11px', color: 'var(--sf-text-muted)', display: 'block', textTransform: 'uppercase', fontWeight: 600, letterSpacing: '0.5px' }}>
            Supplier Pengirim
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', marginTop: '4px', fontWeight: 600, fontSize: '13px', color: 'var(--sf-text-primary)' }}>
            <Building2 size={13} style={{ color: 'var(--sf-text-muted)' }} />
            {shipment.supplier_name || '—'}
          </span>
        </div>

        <div>
          <span style={{ fontSize: '11px', color: 'var(--sf-text-muted)', display: 'block', textTransform: 'uppercase', fontWeight: 600, letterSpacing: '0.5px' }}>
            Restoran Tujuan
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', marginTop: '4px', fontWeight: 600, fontSize: '13px', color: 'var(--sf-text-primary)' }}>
            <MapPin size={13} style={{ color: 'var(--sf-text-muted)' }} />
            {shipment.restaurant_name || '—'}
          </span>
        </div>

        <div>
          <span style={{ fontSize: '11px', color: 'var(--sf-text-muted)', display: 'block', textTransform: 'uppercase', fontWeight: 600, letterSpacing: '0.5px' }}>
            Tanggal Kirim
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', marginTop: '4px', fontSize: '12.5px', color: 'var(--sf-text-secondary)' }}>
            <Calendar size={13} style={{ color: 'var(--sf-text-muted)' }} />
            {formatDateTime(shipment.shipping_date)}
          </span>
        </div>

        {shipment.estimated_arrival && (
          <div>
            <span style={{ fontSize: '11px', color: 'var(--sf-text-muted)', display: 'block', textTransform: 'uppercase', fontWeight: 600, letterSpacing: '0.5px' }}>
              Estimasi Tiba
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', marginTop: '4px', fontSize: '12.5px', color: 'var(--sf-text-secondary)' }}>
              <Clock size={13} style={{ color: 'var(--sf-text-muted)' }} />
              {formatDateTime(shipment.estimated_arrival)}
            </span>
          </div>
        )}
      </div>

      {/* Armada & Kurir summary bar */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '0.625rem',
          padding: '0.75rem 0.875rem',
          backgroundColor: 'var(--sf-surface)',
          border: '1px solid var(--sf-border-subtle)',
          borderRadius: 'var(--sf-radius)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Truck size={15} style={{ color: 'var(--sf-primary)', flexShrink: 0 }} />
          <div>
            <span style={{ fontSize: '10.5px', color: 'var(--sf-text-muted)', display: 'block', textTransform: 'uppercase', fontWeight: 600 }}>
              Kurir / Ekspedisi
            </span>
            <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--sf-text-primary)' }}>
              {shipment.courier_name}
            </span>
          </div>
        </div>

        {shipment.driver_name && (
          <div>
            <span style={{ fontSize: '10.5px', color: 'var(--sf-text-muted)', display: 'block', textTransform: 'uppercase', fontWeight: 600 }}>
              Nama Pengemudi
            </span>
            <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--sf-text-primary)' }}>
              {shipment.driver_name}
            </span>
          </div>
        )}

        {shipment.vehicle_number && (
          <div>
            <span style={{ fontSize: '10.5px', color: 'var(--sf-text-muted)', display: 'block', textTransform: 'uppercase', fontWeight: 600 }}>
              No. Kendaraan
            </span>
            <span className="sf-mono" style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--sf-text-primary)' }}>
              {shipment.vehicle_number}
            </span>
          </div>
        )}

        {shipment.tracking_number && (
          <div>
            <span style={{ fontSize: '10.5px', color: 'var(--sf-text-muted)', display: 'block', textTransform: 'uppercase', fontWeight: 600 }}>
              No. Resi / Tracking
            </span>
            <span className="sf-mono" style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--sf-text-primary)' }}>
              {shipment.tracking_number}
            </span>
          </div>
        )}
      </div>

      {/* Catatan pengiriman */}
      {shipment.shipping_notes && (
        <div
          style={{
            padding: '0.625rem 0.875rem',
            backgroundColor: '#fffbeb',
            border: '1px solid #fde68a',
            borderRadius: 'var(--sf-radius)',
            fontSize: '12.5px',
            color: '#92400e',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '8px',
          }}
        >
          <Box size={14} style={{ marginTop: '2px', flexShrink: 0 }} />
          <div>
            <strong style={{ fontWeight: 600 }}>Catatan Pengiriman: </strong>
            <span>{shipment.shipping_notes}</span>
          </div>
        </div>
      )}

      {/* Item Komoditas Section — Prominent & Highly Readable */}
      <div style={{ marginTop: '0.25rem' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '8px',
            marginBottom: '0.5rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '26px',
                height: '26px',
                backgroundColor: '#eff6ff',
                color: 'var(--sf-primary)',
                borderRadius: 'var(--sf-radius)',
              }}
            >
              <Package size={15} />
            </div>
            <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 600, color: 'var(--sf-text-primary)' }}>
              Rincian Item Komoditas
            </h4>
            <span
              style={{
                fontSize: '11.5px',
                fontWeight: 600,
                color: 'var(--sf-text-secondary)',
                backgroundColor: 'var(--sf-bg)',
                padding: '2px 8px',
                borderRadius: '12px',
                border: '1px solid var(--sf-border-subtle)',
              }}
            >
              {items.length} Komoditas
            </span>
          </div>

          <span
            style={{
              fontSize: '11.5px',
              color: 'var(--sf-text-muted)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            <ArrowRightLeft size={12} />
            Geser tabel ke samping untuk melihat seluruh rincian
          </span>
        </div>

        {/* Scrollable Table Container */}
        <div
          className="sf-table-wrapper"
          tabIndex={0}
          role="region"
          aria-label="Tabel rincian item komoditas pengiriman"
          style={{
            border: '1px solid var(--sf-border)',
            borderRadius: 'var(--sf-radius)',
            backgroundColor: 'var(--sf-surface)',
          }}
        >
          <table className="sf-table" style={{ minWidth: 840, width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ backgroundColor: '#f8fafc' }}>
                <th style={{ width: '44px', textAlign: 'center', padding: '10px 8px' }}>#</th>
                <th style={{ minWidth: '220px', padding: '10px 14px' }}>Komoditas</th>
                <th className="sf-text-right" style={{ minWidth: '105px', padding: '10px 14px' }}>Dipesan</th>
                <th className="sf-text-right" style={{ minWidth: '110px', padding: '10px 14px' }}>Disetujui PO</th>
                <th className="sf-text-right" style={{ minWidth: '120px', padding: '10px 14px', color: 'var(--sf-primary)' }}>
                  Jumlah Dikirim
                </th>
                <th className="sf-text-right" style={{ minWidth: '125px', padding: '10px 14px' }}>Harga Satuan</th>
                <th className="sf-text-right" style={{ minWidth: '135px', padding: '10px 14px' }}>Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '24px 16px', color: 'var(--sf-text-muted)' }}>
                    Tidak ada item komoditas pada pengiriman ini.
                  </td>
                </tr>
              ) : (
                items.map((item, idx) => (
                  <tr key={item.id} style={{ borderBottom: '1px solid var(--sf-border-subtle)' }}>
                    <td style={{ textAlign: 'center', color: 'var(--sf-text-muted)', fontSize: '12px', padding: '12px 8px' }}>
                      {idx + 1}
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <div style={{ fontWeight: 600, fontSize: '13.5px', color: 'var(--sf-text-primary)', lineHeight: 1.35 }}>
                        {item.item_name_snapshot}
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--sf-text-muted)', marginTop: '2px' }}>
                        Satuan pengiriman: <strong style={{ color: 'var(--sf-text-secondary)' }}>{item.unit}</strong>
                      </div>
                    </td>
                    <td className="sf-text-right sf-mono" style={{ fontSize: '13px', padding: '12px 14px', color: 'var(--sf-text-secondary)' }}>
                      {formatQuantity(item.ordered_quantity)} {item.unit}
                    </td>
                    <td className="sf-text-right sf-mono" style={{ fontSize: '13px', padding: '12px 14px', color: 'var(--sf-text-secondary)' }}>
                      {item.confirmed_quantity != null ? `${formatQuantity(item.confirmed_quantity)} ${item.unit}` : '—'}
                    </td>
                    <td
                      className="sf-text-right sf-mono"
                      style={{
                        padding: '12px 14px',
                        backgroundColor: '#eff6ff',
                        color: 'var(--sf-primary)',
                        fontWeight: 700,
                        fontSize: '13.5px',
                      }}
                    >
                      {formatQuantity(item.shipped_quantity)} {item.unit}
                    </td>
                    <td className="sf-text-right sf-mono" style={{ fontSize: '13px', padding: '12px 14px', color: 'var(--sf-text-secondary)' }}>
                      {formatCurrency(item.unit_price)}
                    </td>
                    <td className="sf-text-right sf-mono" style={{ fontWeight: 700, fontSize: '13.5px', padding: '12px 14px', color: 'var(--sf-text-primary)' }}>
                      {formatCurrency(item.subtotal_price)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {items.length > 0 && (
              <tfoot>
                <tr style={{ backgroundColor: '#fafbfc', borderTop: '2px solid var(--sf-border)' }}>
                  <td colSpan={4} style={{ textAlign: 'right', fontWeight: 600, padding: '12px 14px', fontSize: '13px', color: 'var(--sf-text-secondary)' }}>
                    Total Komoditas:
                  </td>
                  <td className="sf-text-right sf-mono" style={{ fontWeight: 700, color: 'var(--sf-primary)', padding: '12px 14px', fontSize: '13.5px', backgroundColor: '#eff6ff' }}>
                    {formatQuantity(totalShippedQty)} unit
                  </td>
                  <td style={{ textAlign: 'right', fontWeight: 600, padding: '12px 14px', fontSize: '13px', color: 'var(--sf-text-secondary)' }}>
                    Total Nilai:
                  </td>
                  <td className="sf-text-right sf-mono" style={{ fontWeight: 700, color: 'var(--sf-primary)', padding: '12px 14px', fontSize: '14px' }}>
                    {formatCurrency(totalValue)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Timestamps */}
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', fontSize: '11.5px', color: 'var(--sf-text-muted)', paddingTop: '4px' }}>
        <span>Dibuat: {shipment.created_at ? formatDateTime(shipment.created_at) : '—'}</span>
        <span>Pembaruan Terakhir: {shipment.updated_at ? formatDateTime(shipment.updated_at) : '—'}</span>
      </div>
    </Modal>
  );
}

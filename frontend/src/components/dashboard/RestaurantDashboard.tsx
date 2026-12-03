import { ClipboardList, Clock, FileText, Truck, Wallet } from 'lucide-react';
import StatCard from '../common/StatCard';
import StatusBadge from '../common/StatusBadge';
import EmptyState from '../common/EmptyState';
import type { RestaurantDashboardData } from '../../types/dashboard';
import {
  formatCurrency,
  formatDate,
  formatQuantity,
  getPOStatusInfo,
} from '../../lib/formatters';

interface Props {
  data: RestaurantDashboardData;
}

export default function RestaurantDashboard({ data }: Props) {
  const { metrics, recent_orders } = data;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* ── 1. Procurement Flow KPIs ─────────────────────────────────────── */}
      <div className="sf-section">
        <h3 className="sf-section-title">Status Pengadaan Restoran</h3>
        <div className="sf-stats-grid--4">
          <StatCard
            variant="emerald"
            label="Pesanan Aktif"
            value={metrics.active_orders}
            pill="Aktif"
            caption="Tahap konfirmasi & proses admin"
            icon={<ClipboardList size={18} />}
          />

          <StatCard
            variant="orange"
            label="Dalam Pengiriman"
            value={metrics.in_transit_orders}
            pill="Transit"
            caption="Sedang dikirim menuju lokasi"
            icon={<Truck size={18} />}
          />

          <StatCard
            variant="rose"
            label="Menunggu Pembayaran"
            value={metrics.need_payment_orders}
            pill="Tagihan"
            caption="Barang diterima, siap bayar"
            icon={<Clock size={18} />}
          />

          <StatCard
            variant="hero"
            label="Realisasi Pengeluaran"
            value={formatCurrency(metrics.monthly_spend)}
            pill="100% Tercatat"
            caption="Total pengadaan selesai"
            icon={<Wallet size={18} />}
            isCurrency
          />
        </div>
      </div>

      {/* ── 2. Recent Orders Table ───────────────────────────────────────── */}
      <section className="sf-section">
        <div className="sf-section-header">
          <div className="sf-section-header-left">
            <h3 className="sf-section-title">Riwayat Purchase Order Terbaru</h3>
            <span className="sf-section-count sf-section-count--mint">{recent_orders.length}</span>
          </div>
        </div>

        {recent_orders.length === 0 ? (
          <EmptyState
            title="Belum ada riwayat pesanan"
            description="Anda belum memiliki riwayat Purchase Order. Buka katalog produk untuk memulai pemesanan bahan baku segar."
          />
        ) : (
          <div className="sf-table-card">
            <div className="sf-table-wrapper">
              <table className="sf-table">
                <thead>
                  <tr>
                    <th>Nomor PO</th>
                    <th>Tanggal Order</th>
                    <th>Estimasi Tiba</th>
                    <th>Ringkasan Komoditas</th>
                    <th style={{ textAlign: 'right' }}>Total Tagihan</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recent_orders.map((po) => {
                    const statusInfo = getPOStatusInfo(po.status);
                    const isPending = po.status?.toUpperCase() === 'SUBMITTED';
                    const itemSummary = po.items
                      ?.map((i) => `${i.item_name_snapshot} (${formatQuantity(i.ordered_quantity)} ${i.unit})`)
                      .join(', ');

                    return (
                      <tr key={po.id}>
                        <td>
                          <span className="sf-table-po-link">
                            <FileText size={14} aria-hidden="true" />
                            <span className="sf-table-po-number">{po.po_number}</span>
                          </span>
                        </td>
                        <td className="sf-table-num">{formatDate(po.order_date)}</td>
                        <td className="sf-table-num">{formatDate(po.expected_delivery_date)}</td>
                        <td>
                          <div className="sf-table-item-summary" title={itemSummary}>
                            {itemSummary || `${po.items?.length || 0} item`}
                          </div>
                        </td>
                        <td className="sf-table-amount" style={{ textAlign: 'right' }}>
                          {formatCurrency(po.total_amount)}
                        </td>
                        <td>
                          <StatusBadge
                            label={statusInfo.label}
                            variant={statusInfo.variant}
                            pulse={isPending}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

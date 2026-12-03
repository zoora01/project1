import {
  ClipboardList,
  Clock,
  FileText,
  Store,
  Users,
  Utensils,
  Wallet,
} from 'lucide-react';
import StatCard from '../common/StatCard';
import StatusBadge from '../common/StatusBadge';
import EmptyState from '../common/EmptyState';
import type { AdminDashboardData } from '../../types/dashboard';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  getPOStatusInfo,
} from '../../lib/formatters';

interface Props {
  data: AdminDashboardData;
}

export default function AdminDashboard({ data }: Props) {
  const { metrics, recent_orders, recent_logs } = data;
  const pendingOrdersCount = recent_orders.filter(
    (po) => po.status?.toUpperCase() === 'SUBMITTED'
  ).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* ── 1. Platform Ecosystem Metrics ────────────────────────────────── */}
      <div className="sf-section">
        <h3 className="sf-section-title">Ekosistem Platform Pengadaan</h3>
        <div className="sf-stats-grid--3">
          <StatCard
            variant="orange"
            label="Mitra Pelanggan Terdaftar"
            value={metrics.total_restaurants}
            pill="Aktif"
            caption="Restoran, kafe & tempat makan"
            icon={<Utensils size={18} />}
          />

          <StatCard
            variant="emerald"
            label="Pesanan Menunggu Konfirmasi"
            value={pendingOrdersCount}
            pill="Perlu Tinjauan"
            caption="Dari daftar Purchase Order terkini"
            icon={<Clock size={18} />}
          />

          <StatCard
            variant="purple"
            label="Total Akun Pengguna"
            value={metrics.total_users}
            pill="Role Aktif"
            caption="Admin & mitra pelanggan aktif"
            icon={<Users size={18} />}
          />

          <StatCard
            variant="amber"
            label="Master Katalog Produk"
            value={metrics.total_products}
            pill="SKU Siap"
            caption="Komoditas buah & sayuran segar"
            icon={<Store size={18} />}
          />

          <StatCard
            variant="rose"
            label="Total Purchase Order"
            value={metrics.total_orders}
            pill="Periode Ini"
            caption="Transaksi pengadaan tercatat"
            icon={<ClipboardList size={18} />}
          />

          <StatCard
            variant="hero"
            label="Volume Transaksi Sistem"
            value={formatCurrency(metrics.total_volume)}
            pill="100% Tercatat"
            caption="Akumulasi perputaran"
            icon={<Wallet size={18} />}
            isCurrency
          />
        </div>
      </div>

      {/* ── 2. Recent System-Wide Purchase Orders ────────────────────────── */}
      <section className="sf-section">
        <div className="sf-section-header">
          <div className="sf-section-header-left">
            <h3 className="sf-section-title">Transaksi Purchase Order Terkini</h3>
            <span className="sf-section-count sf-section-count--mint">{recent_orders.length}</span>
          </div>
        </div>

        {recent_orders.length === 0 ? (
          <EmptyState
            title="Belum ada transaksi pengadaan"
            description="Sistem belum mencatat transaksi Purchase Order dari mitra pelanggan."
          />
        ) : (
          <div className="sf-table-card">
            <div className="sf-table-wrapper">
              <table className="sf-table">
                <thead>
                  <tr>
                    <th>Nomor PO</th>
                    <th>Mitra Pelanggan</th>
                    <th>Tanggal Order</th>
                    <th style={{ textAlign: 'right' }}>Total Nilai</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recent_orders.map((po) => {
                    const statusInfo = getPOStatusInfo(po.status);
                    const isPending = po.status?.toUpperCase() === 'SUBMITTED';
                    return (
                      <tr key={po.id}>
                        <td>
                          <span className="sf-table-po-link">
                            <FileText size={14} aria-hidden="true" />
                            <span className="sf-table-po-number">{po.po_number}</span>
                          </span>
                        </td>
                        <td style={{ fontWeight: 500 }}>{po.restaurant_name || '—'}</td>
                        <td className="sf-table-num">{formatDate(po.order_date)}</td>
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

      {/* ── 3. System Activity Logs ───────────────────────────────────────── */}
      <section className="sf-section">
        <div className="sf-section-header">
          <div className="sf-section-header-left">
            <h3 className="sf-section-title">Audit Trail &amp; Log Aktivitas Sistem</h3>
            <span className="sf-section-count sf-section-count--mint">{recent_logs.length}</span>
          </div>
        </div>

        {recent_logs.length === 0 ? (
          <EmptyState
            title="Belum ada catatan aktivitas"
            description="Belum ada log autentikasi atau perubahan data tercatat."
          />
        ) : (
          <div className="sf-table-card">
            <div className="sf-table-wrapper">
              <table className="sf-table">
                <thead>
                  <tr>
                    <th>Waktu (WIB)</th>
                    <th>Pengguna</th>
                    <th>Aksi</th>
                    <th>Objek / Subjek</th>
                    <th>IP Address</th>
                  </tr>
                </thead>
                <tbody>
                  {recent_logs.map((log) => (
                    <tr key={log.id}>
                      <td className="sf-table-num" style={{ color: 'var(--sf-text-secondary)' }}>
                        {formatDateTime(log.created_at)}
                      </td>
                      <td style={{ fontWeight: 500 }}>
                        {log.user?.name || 'Sistem'}
                      </td>
                      <td>
                        <StatusBadge label={log.action} variant="neutral" />
                      </td>
                      <td style={{ color: 'var(--sf-text-secondary)' }}>
                        {log.subject_type?.split('\\').pop() || '—'} #{log.subject_id ?? '—'}
                      </td>
                      <td className="sf-table-num" style={{ color: 'var(--sf-text-muted)' }}>
                        {log.ip_address || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

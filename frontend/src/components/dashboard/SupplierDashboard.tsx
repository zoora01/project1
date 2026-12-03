import type { SupplierDashboardData } from '../../types/dashboard';
import {
  formatCurrency,
  formatDate,
  formatQuantity,
  getPOStatusInfo,
  getStockStatusInfo,
} from '../../lib/formatters';

interface Props {
  data: SupplierDashboardData;
}

export default function SupplierDashboard({ data }: Props) {
  const { metrics, actionable_orders, low_stock_items } = data;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* ── 1. Operational Flow KPIs ────────────────────────────────────── */}
      <div className="sf-section">
        <h3 className="sf-section-title">Status Operasional Pesanan</h3>
        <div className="sf-stats-grid--4">
          <div
            className={`sf-stat-card${
              metrics.new_orders > 0 ? ' sf-stat-card--alert-warning' : ''
            }`}
          >
            <div className="sf-stat-card__header">
              <span className="sf-stat-card__label">Pesanan Baru Masuk</span>
            </div>
            <div className="sf-stat-card__value">{metrics.new_orders}</div>
            <div className="sf-stat-card__note">Menunggu konfirmasi ketersediaan</div>
          </div>

          <div
            className={`sf-stat-card${
              metrics.processing_orders > 0 ? ' sf-stat-card--alert-info' : ''
            }`}
          >
            <div className="sf-stat-card__header">
              <span className="sf-stat-card__label">Sedang Diproses</span>
            </div>
            <div className="sf-stat-card__value">{metrics.processing_orders}</div>
            <div className="sf-stat-card__note">Tahap sortir & pengemasan gudang</div>
          </div>

          <div className="sf-stat-card">
            <div className="sf-stat-card__header">
              <span className="sf-stat-card__label">Dalam Pengiriman</span>
            </div>
            <div className="sf-stat-card__value">{metrics.shipped_orders}</div>
            <div className="sf-stat-card__note">Armada menuju restoran</div>
          </div>

          <div
            className={`sf-stat-card${
              metrics.pending_payments > 0 ? ' sf-stat-card--alert-warning' : ''
            }`}
          >
            <div className="sf-stat-card__header">
              <span className="sf-stat-card__label">Menunggu Pelunasan</span>
            </div>
            <div className="sf-stat-card__value">{metrics.pending_payments}</div>
            <div className="sf-stat-card__note">Pesanan diterima, verifikasi bayar</div>
          </div>
        </div>
      </div>

      {/* ── 2. Inventory & Commercial KPIs ──────────────────────────────── */}
      <div className="sf-section">
        <h3 className="sf-section-title">Inventaris & Performa Komersial</h3>
        <div className="sf-stats-grid--4">
          <div className="sf-stat-card">
            <div className="sf-stat-card__header">
              <span className="sf-stat-card__label">Katalog Produk Aktif</span>
            </div>
            <div className="sf-stat-card__value">{metrics.active_products}</div>
            <div className="sf-stat-card__note">Komoditas sayur, buah & rempah</div>
          </div>

          <div
            className={`sf-stat-card${
              metrics.low_stock_count > 0 ? ' sf-stat-card--alert-warning' : ''
            }`}
          >
            <div className="sf-stat-card__header">
              <span className="sf-stat-card__label">Peringatan Stok Menipis</span>
            </div>
            <div className="sf-stat-card__value">{metrics.low_stock_count}</div>
            <div className="sf-stat-card__note">Stok tersedia ≤ batas minimum</div>
          </div>

          <div
            className={`sf-stat-card${
              metrics.out_of_stock_count > 0 ? ' sf-stat-card--alert-danger' : ''
            }`}
          >
            <div className="sf-stat-card__header">
              <span className="sf-stat-card__label">Produk Habis Stok</span>
            </div>
            <div className="sf-stat-card__value">{metrics.out_of_stock_count}</div>
            <div className="sf-stat-card__note">Perlu restock pasokan petani</div>
          </div>

          <div className="sf-stat-card">
            <div className="sf-stat-card__header">
              <span className="sf-stat-card__label">Total Piutang Berjalan</span>
            </div>
            <div className="sf-stat-card__value">{formatCurrency(metrics.receivables)}</div>
            <div className="sf-stat-card__note">Faktur PO status diterima</div>
          </div>
        </div>
      </div>

      {/* ── 3. Actionable Purchase Orders Table ───────────────────────────── */}
      <section className="sf-section">
        <div className="sf-section-header">
          <div className="sf-section-header-left">
            <h3 className="sf-section-title">Pesanan Memerlukan Tindakan Segera</h3>
            <span className="sf-section-count">{actionable_orders.length}</span>
          </div>
        </div>

        {actionable_orders.length === 0 ? (
          <div className="sf-empty-state-card">
            <div className="sf-empty-state__title">Tidak ada pesanan tertunda</div>
            <p className="sf-empty-state__desc">
              Seluruh Purchase Order yang masuk telah ditindaklanjuti atau selesai diproses.
            </p>
          </div>
        ) : (
          <div className="sf-table-card">
            <div className="sf-table-wrapper">
              <table className="sf-table">
                <thead>
                  <tr>
                    <th>Nomor PO</th>
                    <th>Restoran Pemesan</th>
                    <th>Tanggal Order</th>
                    <th>Estimasi Kirim</th>
                    <th>Ringkasan Komoditas</th>
                    <th style={{ textAlign: 'right' }}>Total Nilai</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {actionable_orders.map((po) => {
                    const statusInfo = getPOStatusInfo(po.status);
                    const itemSummary = po.items
                      ?.map((i) => `${i.item_name_snapshot} (${formatQuantity(i.ordered_quantity)} ${i.unit})`)
                      .join(', ');

                    return (
                      <tr key={po.id}>
                        <td className="sf-table-po-number">{po.po_number}</td>
                        <td style={{ fontWeight: 500 }}>{po.restaurant_name || '—'}</td>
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
                          <span className={`sf-badge sf-badge--${statusInfo.variant}`}>
                            {statusInfo.label}
                          </span>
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

      {/* ── 4. Low Stock Alert Table ─────────────────────────────────────── */}
      <section className="sf-section">
        <div className="sf-section-header">
          <div className="sf-section-header-left">
            <h3 className="sf-section-title">Peringatan Stok Kritis Komoditas</h3>
            <span className="sf-section-count">{low_stock_items.length}</span>
          </div>
        </div>

        {low_stock_items.length === 0 ? (
          <div className="sf-empty-state-card">
            <div className="sf-empty-state__title">Stok komoditas dalam kondisi aman</div>
            <p className="sf-empty-state__desc">
              Tidak ada produk yang berada di bawah atau sama dengan ambang batas minimum stok.
            </p>
          </div>
        ) : (
          <div className="sf-table-card">
            <div className="sf-table-wrapper">
              <table className="sf-table">
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>Nama Komoditas</th>
                    <th>Kategori</th>
                    <th style={{ textAlign: 'right' }}>Stok Fisik</th>
                    <th style={{ textAlign: 'right' }}>Terpesan (Hold)</th>
                    <th style={{ textAlign: 'right' }}>Tersedia</th>
                    <th style={{ textAlign: 'right' }}>Batas Min.</th>
                    <th>Satuan</th>
                    <th>Status Stok</th>
                  </tr>
                </thead>
                <tbody>
                  {low_stock_items.map((prod) => {
                    const statusInfo = getStockStatusInfo(prod.stock_status);
                    return (
                      <tr key={prod.id}>
                        <td className="sf-table-sku">{prod.sku}</td>
                        <td style={{ fontWeight: 500 }}>{prod.name}</td>
                        <td style={{ color: 'var(--sf-text-secondary)' }}>
                          {prod.category_name}
                        </td>
                        <td className="sf-table-num" style={{ textAlign: 'right' }}>
                          {formatQuantity(prod.physical_stock)}
                        </td>
                        <td className="sf-table-num" style={{ textAlign: 'right' }}>
                          {formatQuantity(prod.reserved_stock)}
                        </td>
                        <td
                          className="sf-table-num"
                          style={{
                            textAlign: 'right',
                            fontWeight: 600,
                            color:
                              prod.available_stock <= 0
                                ? 'var(--sf-error-text)'
                                : 'var(--sf-warning-text)',
                          }}
                        >
                          {formatQuantity(prod.available_stock)}
                        </td>
                        <td className="sf-table-num" style={{ textAlign: 'right' }}>
                          {formatQuantity(prod.minimum_stock)}
                        </td>
                        <td>{prod.stock_unit || prod.unit}</td>
                        <td>
                          <span className={`sf-badge sf-badge--${statusInfo.variant}`}>
                            {statusInfo.label}
                          </span>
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

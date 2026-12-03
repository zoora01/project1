import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Eye,
  FileCode,
  History,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import apiClient from '../lib/apiClient';
import { useAuth } from '../contexts/AuthContext';
import { formatDate } from '../lib/formatters';
import type { ActivityLogItem } from '../types/activityLog';
import Modal from '../components/common/Modal';
import Pagination from '../components/common/Pagination';

interface PaginatedResponse<T> {
  data: T[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

export default function ActivityLogsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);

  // Filters
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Selected Log Modal
  const [selectedLog, setSelectedLog] = useState<ActivityLogItem | null>(null);

  const fetchLogs = useCallback(
    async (p = 1) => {
      setLoading(true);
      setError(null);
      try {
        const params: Record<string, string | number> = {
          page: p,
          per_page: 15,
        };
        if (search.trim()) params.q = search.trim();
        if (actionFilter) params.action = actionFilter;
        if (roleFilter && isAdmin) params.role = roleFilter;
        if (dateFrom) params.date_from = dateFrom;
        if (dateTo) params.date_to = dateTo;

        const res = await apiClient.get<PaginatedResponse<ActivityLogItem>>(
          '/activity-logs',
          { params }
        );

        setLogs(res.data.data ?? []);
        setPage(res.data.meta.current_page);
        setLastPage(res.data.meta.last_page);
        setTotal(res.data.meta.total);
      } catch (err: unknown) {
        const errObj = err as { response?: { data?: { message?: string } } };
        setError(
          errObj.response?.data?.message || 'Gagal memuat log aktivitas sistem.'
        );
      } finally {
        setLoading(false);
      }
    },
    [search, actionFilter, roleFilter, dateFrom, dateTo, isAdmin]
  );

  useEffect(() => {
    fetchLogs(1);
  }, [fetchLogs]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchLogs(1);
  };

  const handleResetFilters = () => {
    setSearch('');
    setActionFilter('');
    setRoleFilter('');
    setDateFrom('');
    setDateTo('');
    setTimeout(() => fetchLogs(1), 0);
  };

  const getActionBadgeVariant = (action: string) => {
    const act = action.toUpperCase();
    if (act.includes('CREATE') || act.includes('CONFIRM') || act.includes('VERIFY') || act.includes('ARRIVE') || act.includes('LOGIN')) {
      return 'success';
    }
    if (act.includes('REJECT') || act.includes('CANCEL') || act.includes('LOGOUT') || act.includes('DELETE')) {
      return 'danger';
    }
    if (act.includes('SUBMIT') || act.includes('DISPATCH') || act.includes('PROCESS')) {
      return 'warning';
    }
    if (act.includes('UPDATE') || act.includes('EDIT')) {
      return 'info';
    }
    return 'neutral';
  };

  const isFiltered = Boolean(search || actionFilter || roleFilter || dateFrom || dateTo);

  return (
    <div className="sf-page">
      {/* ── Page Header ──────────────────────────────────────────────────────── */}
      <div className="sf-page-header">
        <div>
          <h1 className="sf-page-title">Log Aktivitas</h1>
          <p className="sf-page-subtitle">
            {isAdmin
              ? 'Pencatatan riwayat audit aktivitas dan perubahan data seluruh pengguna sistem'
              : 'Catatan jejak aktivitas yang dilakukan oleh akun Anda'}
          </p>
        </div>

        <div className="sf-page-header-actions">
          <button
            type="button"
            onClick={() => fetchLogs(page)}
            className="sf-btn sf-btn--secondary"
            disabled={loading}
            title="Muat ulang data"
          >
            <RefreshCw size={14} className={loading ? 'sf-btn-spinner' : ''} />
            <span>Segarkan</span>
          </button>
        </div>
      </div>

      {/* ── Unified Filter Toolbar ───────────────────────────────────────────── */}
      <div className="sf-table-card" style={{ padding: '14px 16px', backgroundColor: '#ffffff' }}>
        <form onSubmit={handleSearchSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* Row 1: Search, Action, Role, Search Button */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            {/* Search */}
            <div style={{ flex: '1 1 240px', position: 'relative' }}>
              <Search
                size={14}
                color="#94a3b8"
                style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
              />
              <input
                type="text"
                className="sf-form-input"
                style={{ paddingLeft: 32 }}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari aksi, IP, atau nama pengguna..."
              />
            </div>

            {/* Action Filter */}
            <div style={{ width: 180 }}>
              <select
                className="sf-form-select"
                value={actionFilter}
                onChange={(e) => {
                  setActionFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">Semua Jenis Aksi</option>
                <option value="LOGIN">Masuk (Login)</option>
                <option value="LOGOUT">Keluar (Logout)</option>
                <option value="CREATE_PURCHASE_ORDER">Buat PO</option>
                <option value="SUBMIT_PURCHASE_ORDER">Submit PO</option>
                <option value="CONFIRM_PURCHASE_ORDER">Konfirmasi PO</option>
                <option value="REJECT_PURCHASE_ORDER">Tolak PO</option>
                <option value="CANCEL_PURCHASE_ORDER">Batal PO</option>
                <option value="CREATE_SHIPMENT">Buat Pengiriman</option>
                <option value="DISPATCH_SHIPMENT">Kirim Pengiriman</option>
                <option value="ARRIVE_SHIPMENT">Pengiriman Tiba</option>
                <option value="CREATE_GOODS_RECEIPT">Penerimaan Barang</option>
                <option value="CREATE_PAYMENT">Ajukan Pembayaran</option>
                <option value="VERIFY_PAYMENT">Verifikasi Pembayaran</option>
                <option value="REJECT_PAYMENT">Tolak Pembayaran</option>
                <option value="UPDATE_STOCK">Ubah Stok</option>
                <option value="UPDATE_PRICE">Ubah Harga</option>
              </select>
            </div>

            {/* Role Filter (Admin Only) */}
            {isAdmin && (
              <div style={{ width: 160 }}>
                <select
                  className="sf-form-select"
                  value={roleFilter}
                  onChange={(e) => {
                    setRoleFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">Semua Role</option>
                  <option value="ADMIN">ADMIN</option>
                  <option value="SUPPLIER">SUPPLIER</option>
                  <option value="RESTAURANT">RESTAURANT</option>
                </select>
              </div>
            )}

            {/* Date Range Inline */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="sf-form-input"
                style={{ width: 135, padding: '6px 8px', fontSize: 12 }}
                title="Tanggal Mulai"
              />
              <span style={{ fontSize: 12, color: 'var(--sf-text-muted)' }}>s/d</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="sf-form-input"
                style={{ width: 135, padding: '6px 8px', fontSize: 12 }}
                title="Tanggal Selesai"
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button type="submit" className="sf-btn sf-btn-primary sf-btn--sm">
                <Search size={13} />
                <span>Cari</span>
              </button>

              {isFiltered && (
                <button
                  type="button"
                  className="sf-btn sf-btn--secondary sf-btn--sm"
                  onClick={handleResetFilters}
                >
                  Reset
                </button>
              )}
            </div>
          </div>
        </form>
      </div>

      {/* ── Table Card ──────────────────────────────────────────────────────── */}
      <div className="sf-table-card">
        {error ? (
          <div style={{ padding: 40, textAlign: 'center' }}>
            <AlertCircle size={28} color="#b91c1c" style={{ margin: '0 auto 8px' }} />
            <div style={{ fontWeight: 600, color: '#1e293b', marginBottom: 4 }}>Terjadi Kendala</div>
            <p style={{ fontSize: 13, color: '#64748b', margin: '0 0 16px' }}>{error}</p>
            <button
              type="button"
              onClick={() => fetchLogs(1)}
              className="sf-btn sf-btn-primary sf-btn--sm"
            >
              Coba Lagi
            </button>
          </div>
        ) : loading && logs.length === 0 ? (
          <div style={{ padding: 50, textAlign: 'center', color: '#64748b' }}>
            <div className="sf-loading-spinner" style={{ margin: '0 auto 12px' }} />
            <div style={{ fontSize: 13, fontWeight: 500 }}>Memuat log audit aktivitas...</div>
          </div>
        ) : logs.length === 0 ? (
          <div className="sf-empty-state">
            <History size={36} className="sf-empty-state__icon" />
            <h3 className="sf-empty-state__title">Tidak Ada Log Aktivitas</h3>
            <p className="sf-empty-state__desc">
              {isFiltered
                ? 'Tidak ada catatan aktivitas yang sesuai dengan kriteria filter pencarian Anda.'
                : 'Belum ada riwayat aktivitas yang tercatat dalam sistem.'}
            </p>
          </div>
        ) : (
          <div className="sf-table-wrapper">
            <table className="sf-table">
              <thead>
                <tr>
                  <th style={{ width: 170 }}>Waktu</th>
                  <th style={{ width: 180 }}>Pengguna / Aktor</th>
                  <th style={{ width: 180 }}>Aksi</th>
                  <th style={{ width: 160 }}>Entitas Target</th>
                  <th style={{ width: 130 }}>Alamat IP</th>
                  <th style={{ width: 90, textAlign: 'center' }}>Detail</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => {
                  const badgeVariant = getActionBadgeVariant(log.action);
                  const roleClass = log.user_role
                    ? `sf-role-badge--${log.user_role.toLowerCase()}`
                    : '';

                  return (
                    <tr key={log.id}>
                      <td>
                        <div style={{ fontWeight: 500, color: '#1e293b' }}>
                          {formatDate(log.created_at)}
                        </div>
                        {log.created_at_human && (
                          <div style={{ fontSize: 11, color: 'var(--sf-text-muted)', marginTop: 2 }}>
                            {log.created_at_human}
                          </div>
                        )}
                      </td>

                      <td>
                        <div style={{ fontWeight: 600, color: '#1e293b' }}>
                          {log.user_name || 'Sistem / Tamu'}
                        </div>
                        {log.user_role && (
                          <div style={{ marginTop: 3 }}>
                            <span className={`sf-role-badge ${roleClass}`}>
                              {log.user_role}
                            </span>
                          </div>
                        )}
                      </td>

                      <td>
                        <span className={`sf-badge sf-badge--${badgeVariant}`}>
                          {log.action_label || log.action}
                        </span>
                      </td>

                      <td>
                        <span className="sf-table-sku">
                          {log.subject_name || 'Entitas'}
                          {log.subject_id ? ` #${log.subject_id}` : ''}
                        </span>
                      </td>

                      <td>
                        <span className="sf-mono" style={{ fontSize: 12, color: 'var(--sf-text-secondary)' }}>
                          {log.ip_address || '—'}
                        </span>
                      </td>

                      <td style={{ textAlign: 'center' }}>
                        <button
                          type="button"
                          onClick={() => setSelectedLog(log)}
                          className="sf-btn sf-btn--secondary sf-btn--sm"
                          title="Lihat rincian data perubahan"
                        >
                          <Eye size={13} />
                          <span>Detail</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* ── Pagination ───────────────────────────────────────────────────── */}
        <Pagination
          meta={{
            current_page: page,
            last_page: lastPage,
            per_page: 15,
            total: total,
          }}
          onPageChange={(p) => fetchLogs(p)}
          isLoading={loading}
        />
      </div>

      {/* ── Modal Detail Log ─────────────────────────────────────────────────── */}
      <Modal
        isOpen={selectedLog !== null}
        onClose={() => setSelectedLog(null)}
        title="Detail Audit Log Aktivitas"
        size="lg"
      >
        {selectedLog && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Metadata Summary Box */}
            <div className="sf-detail-table">
              <div className="sf-detail-row">
                <span className="sf-detail-label">Aksi</span>
                <span className="sf-detail-value">
                  <span className={`sf-badge sf-badge--${getActionBadgeVariant(selectedLog.action)}`}>
                    {selectedLog.action_label || selectedLog.action}
                  </span>
                </span>
              </div>
              <div className="sf-detail-row">
                <span className="sf-detail-label">Waktu</span>
                <span className="sf-detail-value">{formatDate(selectedLog.created_at)}</span>
              </div>
              <div className="sf-detail-row">
                <span className="sf-detail-label">Pengguna</span>
                <span className="sf-detail-value">
                  {selectedLog.user_name || 'Sistem'} ({selectedLog.user_role || '-'})
                </span>
              </div>
              <div className="sf-detail-row">
                <span className="sf-detail-label">Entitas Target</span>
                <span className="sf-detail-value sf-mono">
                  {selectedLog.subject_name || 'Entitas'}
                  {selectedLog.subject_id ? ` #${selectedLog.subject_id}` : ''}
                </span>
              </div>
              <div className="sf-detail-row">
                <span className="sf-detail-label">IP &amp; Device</span>
                <span className="sf-detail-value sf-mono" style={{ fontSize: 12 }}>
                  {selectedLog.ip_address || '—'}
                </span>
              </div>
            </div>

            {/* Old vs New Values */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 13, marginBottom: 8, color: '#1e293b' }}>
                <FileCode size={15} color="#1a4f8a" />
                <span>Data Perubahan (Payload)</span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12 }}>
                {/* Old Values */}
                <div style={{ border: '1px solid var(--sf-border)', borderRadius: 'var(--sf-radius)', overflow: 'hidden' }}>
                  <div style={{ padding: '8px 12px', backgroundColor: 'var(--sf-bg)', fontWeight: 600, fontSize: 11, color: 'var(--sf-text-secondary)', borderBottom: '1px solid var(--sf-border)' }}>
                    Nilai Sebelumnya (Old Values)
                  </div>
                  <pre
                    style={{
                      margin: 0,
                      padding: 12,
                      fontSize: 11,
                      fontFamily: 'monospace',
                      backgroundColor: '#ffffff',
                      color: 'var(--sf-text-primary)',
                      overflowX: 'auto',
                      maxHeight: 220,
                      lineHeight: 1.4,
                    }}
                  >
                    {selectedLog.old_values
                      ? JSON.stringify(selectedLog.old_values, null, 2)
                      : '— (Tidak ada / Data baru)'}
                  </pre>
                </div>

                {/* New Values */}
                <div style={{ border: '1px solid var(--sf-border)', borderRadius: 'var(--sf-radius)', overflow: 'hidden' }}>
                  <div style={{ padding: '8px 12px', backgroundColor: '#f0fdf4', fontWeight: 600, fontSize: 11, color: '#166534', borderBottom: '1px solid #bbf7d0' }}>
                    Nilai Baru (New Values)
                  </div>
                  <pre
                    style={{
                      margin: 0,
                      padding: 12,
                      fontSize: 11,
                      fontFamily: 'monospace',
                      backgroundColor: '#ffffff',
                      color: 'var(--sf-text-primary)',
                      overflowX: 'auto',
                      maxHeight: 220,
                      lineHeight: 1.4,
                    }}
                  >
                    {selectedLog.new_values
                      ? JSON.stringify(selectedLog.new_values, null, 2)
                      : '— (Tidak ada perubahan)'}
                  </pre>
                </div>
              </div>
            </div>

            {/* Security Sanitization Note */}
            <div className="sf-alert sf-alert-warning" style={{ fontSize: 11, gap: 8 }}>
              <ShieldAlert size={14} style={{ flexShrink: 0 }} />
              <span>
                Informasi rahasia (seperti password, token, dan kunci otentikasi) telah otomatis
                disanitasi demi kepatuhan audit keamanan data.
              </span>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

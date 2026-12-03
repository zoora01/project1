import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Check,
  CheckCheck,
  Clock,
  ExternalLink,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import apiClient from '../lib/apiClient';
import type { NotificationItem, NotificationType } from '../types/notification';
import Pagination from '../components/common/Pagination';

interface PaginatedResponse<T> {
  data: T[];
  unread_count: number;
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

export default function NotificationsPage() {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);

  // Filters
  const [search, setSearch] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [typeFilter, setTypeFilter] = useState<string>('');

  const fetchNotifications = useCallback(
    async (p = 1) => {
      setLoading(true);
      setError(null);
      try {
        const params: Record<string, string | number | boolean> = {
          page: p,
          per_page: 15,
        };
        if (search.trim()) params.q = search.trim();
        if (unreadOnly) params.unread_only = true;
        if (typeFilter) params.type = typeFilter;

        const res = await apiClient.get<PaginatedResponse<NotificationItem>>(
          '/notifications',
          { params }
        );

        setNotifications(res.data.data ?? []);
        setUnreadCount(res.data.unread_count ?? 0);
        setPage(res.data.meta.current_page);
        setLastPage(res.data.meta.last_page);
        setTotal(res.data.meta.total);
      } catch (err: unknown) {
        const errObj = err as { response?: { data?: { message?: string } } };
        setError(
          errObj.response?.data?.message || 'Gagal memuat riwayat notifikasi.'
        );
      } finally {
        setLoading(false);
      }
    },
    [search, unreadOnly, typeFilter]
  );

  useEffect(() => {
    fetchNotifications(1);
  }, [fetchNotifications]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchNotifications(1);
  };

  const handleResetFilters = () => {
    setSearch('');
    setTypeFilter('');
    setUnreadOnly(false);
    setTimeout(() => fetchNotifications(1), 0);
  };

  const handleMarkAsRead = async (notif: NotificationItem) => {
    if (notif.is_read) return;
    try {
      await apiClient.put(`/notifications/${notif.id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, is_read: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      // Ignore
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiClient.put('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch {
      // Ignore
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiClient.delete(`/notifications/${id}`);
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      setTotal((t) => Math.max(0, t - 1));
    } catch {
      // Ignore
    }
  };

  const getTypeBadgeClass = (type: NotificationType) => {
    switch (type) {
      case 'SUCCESS':
        return 'sf-badge--success';
      case 'WARNING':
        return 'sf-badge--warning';
      case 'DANGER':
        return 'sf-badge--danger';
      default:
        return 'sf-badge--info';
    }
  };

  const getTypeLabel = (type: NotificationType) => {
    switch (type) {
      case 'SUCCESS':
        return 'Berhasil';
      case 'WARNING':
        return 'Peringatan';
      case 'DANGER':
        return 'Kritis';
      default:
        return 'Info';
    }
  };

  const isFiltered = Boolean(search || unreadOnly || typeFilter);

  return (
    <div className="sf-page">
      {/* ── Page Header ──────────────────────────────────────────────────────── */}
      <div className="sf-page-header">
        <div>
          <h1 className="sf-page-title">Pusat Notifikasi</h1>
          <p className="sf-page-subtitle">
            Pantau pemberitahuan status pesanan, pengiriman, dan pembayaran akun Anda
          </p>
        </div>

        <div className="sf-page-header-actions">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="sf-btn sf-btn-primary"
              title="Tandai semua notifikasi belum dibaca menjadi dibaca"
            >
              <CheckCheck size={14} />
              <span>Tandai Semua Dibaca ({unreadCount})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => fetchNotifications(page)}
            className="sf-btn sf-btn--secondary"
            disabled={loading}
            title="Muat ulang data notifikasi"
          >
            <RefreshCw size={14} className={loading ? 'sf-btn-spinner' : ''} />
            <span>Segarkan</span>
          </button>
        </div>
      </div>

      {/* ── Filter Toolbar ───────────────────────────────────────────────────── */}
      <div className="sf-table-card" style={{ padding: '12px 16px', backgroundColor: '#ffffff' }}>
        <form
          onSubmit={handleSearchSubmit}
          style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}
        >
          {/* Left: Search input */}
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
              placeholder="Cari isi pesan atau judul notifikasi..."
            />
          </div>

          {/* Right: Status Tabs & Type Filter */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            {/* Status Tabs */}
            <div className="sf-tabs">
              <button
                type="button"
                onClick={() => {
                  setUnreadOnly(false);
                  setTimeout(() => fetchNotifications(1), 0);
                }}
                className={`sf-tab-btn ${!unreadOnly ? 'sf-tab-btn--active' : ''}`}
                style={{ padding: '5px 12px', fontSize: 12 }}
              >
                Semua
              </button>
              <button
                type="button"
                onClick={() => {
                  setUnreadOnly(true);
                  setTimeout(() => fetchNotifications(1), 0);
                }}
                className={`sf-tab-btn ${unreadOnly ? 'sf-tab-btn--active' : ''}`}
                style={{ padding: '5px 12px', fontSize: 12 }}
              >
                <span>Belum Dibaca</span>
                {unreadCount > 0 && <span className="sf-tab-count">{unreadCount}</span>}
              </button>
            </div>

            {/* Type Dropdown */}
            <div style={{ width: 150 }}>
              <select
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value);
                  setTimeout(() => fetchNotifications(1), 0);
                }}
                className="sf-form-select"
                style={{ height: 34, fontSize: 12 }}
              >
                <option value="">Semua Tipe</option>
                <option value="INFO">Informasi</option>
                <option value="SUCCESS">Berhasil</option>
                <option value="WARNING">Peringatan</option>
                <option value="DANGER">Kritis</option>
              </select>
            </div>

            <button type="submit" className="sf-btn sf-btn-primary sf-btn--sm">
              <Search size={13} />
              <span>Cari</span>
            </button>

            {isFiltered && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="sf-btn sf-btn--secondary sf-btn--sm"
              >
                Reset
              </button>
            )}
          </div>
        </form>
      </div>

      {/* ── Notification Items List ──────────────────────────────────────────── */}
      <div className="sf-table-card">
        {error ? (
          <div style={{ padding: 40, textAlign: 'center' }}>
            <AlertCircle size={28} color="#b91c1c" style={{ margin: '0 auto 8px' }} />
            <div style={{ fontWeight: 600, color: '#1e293b', marginBottom: 4 }}>Terjadi Kendala</div>
            <p style={{ fontSize: 13, color: '#64748b', margin: '0 0 16px' }}>{error}</p>
            <button
              type="button"
              onClick={() => fetchNotifications(1)}
              className="sf-btn sf-btn-primary sf-btn--sm"
            >
              Coba Lagi
            </button>
          </div>
        ) : loading && notifications.length === 0 ? (
          <div style={{ padding: 50, textAlign: 'center', color: '#64748b' }}>
            <div className="sf-loading-spinner" style={{ margin: '0 auto 12px' }} />
            <div style={{ fontSize: 13, fontWeight: 500 }}>Memuat riwayat notifikasi...</div>
          </div>
        ) : notifications.length === 0 ? (
          <div className="sf-empty-state">
            <Bell size={36} className="sf-empty-state__icon" />
            <h3 className="sf-empty-state__title">Tidak Ada Notifikasi</h3>
            <p className="sf-empty-state__desc">
              {isFiltered
                ? 'Tidak ada notifikasi yang sesuai dengan kriteria filter pencarian Anda.'
                : 'Belum ada pemberitahuan aktivitas terbaru untuk akun Anda.'}
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {notifications.map((notif) => {
              const isUnread = !notif.is_read;

              return (
                <div
                  key={notif.id}
                  style={{
                    padding: '14px 18px',
                    borderBottom: '1px solid var(--sf-border-subtle)',
                    borderLeft: isUnread ? '3px solid var(--sf-primary)' : '3px solid transparent',
                    backgroundColor: isUnread ? '#f8fafc' : '#ffffff',
                    transition: 'background-color 0.12s ease',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  {/* Top line: Badges, Title, and Timestamp */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      {/* Unread indicator dot */}
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          backgroundColor: isUnread ? 'var(--sf-primary)' : '#cbd5e1',
                          display: 'inline-block',
                          flexShrink: 0,
                        }}
                        title={isUnread ? 'Belum dibaca' : 'Sudah dibaca'}
                      />

                      <span
                        className={`sf-badge ${getTypeBadgeClass(notif.type)}`}
                        style={{ fontSize: 10, height: 20, padding: '0 6px' }}
                      >
                        {getTypeLabel(notif.type)}
                      </span>

                      {isUnread && (
                        <span
                          className="sf-badge sf-badge--primary"
                          style={{ fontSize: 10, height: 20, padding: '0 6px' }}
                        >
                          Baru
                        </span>
                      )}

                      <span
                        style={{
                          fontSize: 13.5,
                          fontWeight: isUnread ? 700 : 600,
                          color: isUnread ? '#0f172a' : '#334155',
                        }}
                      >
                        {notif.title}
                      </span>
                    </div>

                    <div
                      style={{
                        fontSize: 11.5,
                        color: 'var(--sf-text-muted)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      <Clock size={12} />
                      <span>{notif.created_at_human || 'Baru saja'}</span>
                    </div>
                  </div>

                  {/* Message body */}
                  <div
                    style={{
                      fontSize: 13,
                      color: isUnread ? '#334155' : '#64748b',
                      lineHeight: 1.5,
                      wordBreak: 'break-word',
                      paddingLeft: 16,
                    }}
                  >
                    {notif.message}
                  </div>

                  {/* Bottom Action Buttons */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      flexWrap: 'wrap',
                      paddingLeft: 16,
                      marginTop: 2,
                    }}
                  >
                    <div>
                      {notif.action_url && (
                        <button
                          type="button"
                          onClick={() => {
                            handleMarkAsRead(notif);
                            navigate(notif.action_url!);
                          }}
                          className="sf-btn sf-btn--secondary sf-btn--sm"
                          title="Buka halaman terkait notifikasi ini"
                        >
                          <span>Buka Halaman</span>
                          <ExternalLink size={12} />
                        </button>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {isUnread && (
                        <button
                          type="button"
                          onClick={() => handleMarkAsRead(notif)}
                          className="sf-btn sf-btn-ghost sf-btn--sm"
                          title="Tandai telah dibaca"
                        >
                          <Check size={13} color="#15803d" />
                          <span style={{ color: '#15803d' }}>Tandai Dibaca</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleDelete(notif.id)}
                        className="sf-btn sf-btn-ghost sf-btn--sm"
                        title="Hapus notifikasi ini"
                        style={{ color: '#94a3b8' }}
                      >
                        <Trash2 size={13} />
                        <span>Hapus</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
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
          onPageChange={(p) => fetchNotifications(p)}
          isLoading={loading}
        />
      </div>
    </div>
  );
}

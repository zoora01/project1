import { useState, useEffect, useRef, useCallback } from 'react';
import { AlertCircle, Bell, CheckCheck, Clock, ExternalLink, RefreshCw, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import apiClient from '../../lib/apiClient';
import type { NotificationItem } from '../../types/notification';

export default function NotificationBell() {
  const [isOpen, setIsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  const fetchUnreadCount = useCallback(async () => {
    try {
      const res = await apiClient.get('/notifications/unread-count');
      if (res.data.success) {
        setUnreadCount(res.data.unread_count || 0);
      }
    } catch {
      // Ignore background error
    }
  }, []);

  const fetchRecentNotifications = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get('/notifications', {
        params: { per_page: 6 },
      });
      if (res.data.success) {
        setNotifications(res.data.data || []);
        if (typeof res.data.unread_count === 'number') {
          setUnreadCount(res.data.unread_count);
        }
      }
    } catch {
      setError('Gagal memuat notifikasi terbaru.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUnreadCount();
    const interval = setInterval(fetchUnreadCount, 30000);
    return () => clearInterval(interval);
  }, [fetchUnreadCount]);

  const handleToggle = () => {
    if (!isOpen) {
      fetchRecentNotifications();
    }
    setIsOpen((prev) => !prev);
  };

  // Close when clicked outside or Escape
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleMarkAsRead = async (notif: NotificationItem) => {
    if (!notif.is_read) {
      try {
        await apiClient.put(`/notifications/${notif.id}/read`);
        setNotifications((prev) =>
          prev.map((n) => (n.id === notif.id ? { ...n, is_read: true } : n))
        );
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {
        // Ignore
      }
    }

    setIsOpen(false);
    if (notif.action_url) {
      navigate(notif.action_url);
    }
  };

  const handleMarkAllRead = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      setMarkingAll(true);
      await apiClient.put('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch {
      // Ignore
    } finally {
      setMarkingAll(false);
    }
  };

  const getTypeVariant = (type: string) => {
    switch (type?.toUpperCase()) {
      case 'SUCCESS':
        return 'success';
      case 'WARNING':
        return 'warning';
      case 'DANGER':
        return 'danger';
      default:
        return 'info';
    }
  };

  return (
    <div className="sf-notif-bell-container" ref={dropdownRef}>
      <button
        type="button"
        onClick={handleToggle}
        className={`sf-notif-bell-btn ${isOpen ? 'sf-notif-bell-btn--active' : ''}`}
        title="Notifikasi"
        aria-label="Buka panel notifikasi"
        aria-expanded={isOpen}
      >
        <Bell size={18} />
        {unreadCount > 0 && (
          <span className="sf-notif-badge" aria-label={`${unreadCount} notifikasi baru`}>
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="sf-notif-panel" role="region" aria-label="Panel Notifikasi">
          {/* Header */}
          <div className="sf-notif-header">
            <div className="sf-notif-header-left">
              <h4 className="sf-notif-title">Notifikasi</h4>
              {unreadCount > 0 && (
                <span className="sf-badge sf-badge--danger" style={{ fontSize: '10px', padding: '1px 6px' }}>
                  {unreadCount} baru
                </span>
              )}
            </div>

            <div className="sf-notif-header-actions">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  disabled={markingAll}
                  className="sf-notif-mark-all-btn"
                  title="Tandai semua notifikasi sudah dibaca"
                >
                  <CheckCheck size={14} />
                  <span>{markingAll ? 'Memproses...' : 'Tandai semua'}</span>
                </button>
              )}
              <button
                type="button"
                className="sf-notif-close-btn"
                onClick={() => setIsOpen(false)}
                title="Tutup panel"
                aria-label="Tutup panel"
              >
                <X size={15} />
              </button>
            </div>
          </div>

          {/* List */}
          <div className="sf-notif-list">
            {loading ? (
              <div style={{ textAlign: 'center', padding: '36px 16px', color: 'var(--sf-text-muted)', fontSize: '12.5px' }}>
                <div className="sf-loading-spinner" style={{ margin: '0 auto 8px', width: '22px', height: '22px' }} />
                <span>Memuat notifikasi...</span>
              </div>
            ) : error ? (
              <div style={{ textAlign: 'center', padding: '28px 16px', color: 'var(--sf-error-text)', fontSize: '12px' }}>
                <AlertCircle size={24} style={{ margin: '0 auto 6px', color: 'var(--sf-error-text)' }} />
                <p style={{ margin: '0 0 8px' }}>{error}</p>
                <button
                  type="button"
                  className="sf-btn sf-btn--secondary sf-btn--sm"
                  onClick={fetchRecentNotifications}
                >
                  <RefreshCw size={12} /> Coba Lagi
                </button>
              </div>
            ) : notifications.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '36px 20px', color: 'var(--sf-text-muted)' }}>
                <Bell size={28} style={{ margin: '0 auto 8px', color: 'var(--sf-border)' }} />
                <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--sf-text-secondary)', marginBottom: '3px' }}>
                  Belum ada notifikasi
                </div>
                <p style={{ fontSize: '11.5px', margin: 0, lineHeight: 1.4 }}>
                  Notifikasi pesanan, pengiriman, dan pembayaran akan muncul di sini.
                </p>
              </div>
            ) : (
              notifications.map((notif) => {
                const variant = getTypeVariant(notif.type);
                return (
                  <div
                    key={notif.id}
                    onClick={() => handleMarkAsRead(notif)}
                    className={`sf-notif-item ${!notif.is_read ? 'sf-notif-item--unread' : ''}`}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleMarkAsRead(notif);
                      }
                    }}
                  >
                    <div className={`sf-notif-dot ${notif.is_read ? 'sf-notif-dot--read' : 'sf-notif-dot--unread'}`} />

                    <div className="sf-notif-content">
                      <div className="sf-notif-item-header">
                        <span className="sf-notif-item-title">{notif.title}</span>
                        <span className={`sf-badge sf-badge--${variant} sf-notif-item-type`}>
                          {notif.type}
                        </span>
                      </div>

                      <p className="sf-notif-item-message">{notif.message}</p>

                      <div className="sf-notif-item-meta">
                        <span className="sf-notif-item-time">
                          <Clock size={11} />
                          {notif.created_at_human || 'Baru saja'}
                        </span>
                        {notif.action_url && (
                          <span className="sf-notif-item-action-link">
                            Lihat <ExternalLink size={10} />
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="sf-notif-footer">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                navigate('/notifications');
              }}
              className="sf-notif-footer-link"
            >
              Lihat Riwayat Lengkap &rarr;
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

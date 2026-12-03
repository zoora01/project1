/**
 * Sidebar — role-aware vertical navigation panel.
 *
 * Reads user role from AuthContext to render the correct nav items.
 * Brand logo at top, nav items in middle, version at bottom.
 */
import { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import apiClient from '../../lib/apiClient';
import NavItem from './NavItem';
import { NAV_CONFIG } from './navConfig';
import type { RoleName } from '../../types/auth';

interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
}

export default function Sidebar({ isOpen = false, onClose }: SidebarProps) {
  const { user } = useAuth();
  const [companyName, setCompanyName] = useState<string>('PT Wiragati Utama');
  const [pendingOrdersCount, setPendingOrdersCount] = useState<number>(0);
  const [pendingRegistrationsCount, setPendingRegistrationsCount] = useState<number>(0);

  useEffect(() => {
    apiClient
      .get('/company-info')
      .then((res) => {
        if (res.data?.data?.name) setCompanyName(res.data.data.name);
      })
      .catch(() => {});
    const onCompanyUpdated = (e: any) => {
      if (e?.detail?.name) setCompanyName(e.detail.name);
    };
    window.addEventListener('sf-company-updated', onCompanyUpdated);
    return () => window.removeEventListener('sf-company-updated', onCompanyUpdated);
  }, []);

  const userRoleStr =
    typeof user?.role === 'string'
      ? user.role
      : (user?.role as any)?.name;
  const role = userRoleStr ? (userRoleStr.toUpperCase() as RoleName) : undefined;
  const navItems = role ? NAV_CONFIG[role] ?? [] : [];

  useEffect(() => {
    if (role !== 'ADMIN') return;
    const fetchPending = () => {
      apiClient
        .get('/purchase-orders', { params: { status: 'SUBMITTED', per_page: 1 } })
        .then((res) => {
          setPendingOrdersCount(res.data?.meta?.pending_count ?? res.data?.meta?.total ?? 0);
        })
        .catch(() => {});
    };
    fetchPending();

    const onUpdated = (e: any) => {
      if (e?.detail?.pendingCount !== undefined) {
        setPendingOrdersCount(e.detail.pendingCount);
      } else {
        fetchPending();
      }
    };
    window.addEventListener('sf-orders-updated', onUpdated);

    const fetchPendingRegs = () => {
      apiClient
        .get('/admin/registrations', { params: { status: 'PENDING', per_page: 1 } })
        .then((res) => {
          setPendingRegistrationsCount(res.data?.meta?.pending_count ?? res.data?.meta?.total ?? 0);
        })
        .catch(() => {});
    };
    fetchPendingRegs();
    const onRegsUpdated = (e: any) => {
      if (e?.detail?.pendingCount !== undefined) {
        setPendingRegistrationsCount(e.detail.pendingCount);
      } else {
        fetchPendingRegs();
      }
    };
    window.addEventListener('sf-registrations-updated', onRegsUpdated);

    return () => {
      window.removeEventListener('sf-orders-updated', onUpdated);
      window.removeEventListener('sf-registrations-updated', onRegsUpdated);
    };
  }, [role]);

  return (
    <>
      {isOpen && (
        <div
          className="sf-sidebar-backdrop"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        className={`sf-sidebar${isOpen ? ' sf-sidebar--open' : ''}`}
        aria-label="Navigasi utama"
      >
        {/* Brand */}
        <div className="sf-sidebar-brand">
          <div className="sf-sidebar-logo" aria-hidden="true">SF</div>
          <div className="sf-sidebar-brand-text">
            <span className="sf-sidebar-brand-name">SupplyFlow</span>
            <span className="sf-sidebar-brand-tagline">{companyName}</span>
          </div>
        </div>

        {/* Nav */}
        <nav className="sf-sidebar-nav" onClick={() => onClose?.()}>
          <svg
            className="sf-sidebar-contour"
            viewBox="0 0 240 500"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
            preserveAspectRatio="xMidYMid slice"
            aria-hidden="true"
          >
            <path d="M-20 420 C40 380, 120 400, 180 340 C220 300, 210 220, 260 180" />
            <path d="M-20 450 C50 410, 130 430, 195 365 C235 325, 225 250, 270 210" />
            <path d="M-10 390 C35 350, 105 370, 160 315 C195 280, 190 205, 240 160" />
            <circle cx="105" cy="280" r="2.5" fill="currentColor" />
            <circle cx="75" cy="320" r="2" fill="currentColor" />
          </svg>
          <div className="sf-nav-section-label">
            {role === 'ADMIN' ? 'PENGADAAN OPERASIONAL' : 'MENU PELANGGAN'}
          </div>
          {navItems.map((item) => (
            <NavItem
              key={item.path}
              item={item}
              badgeCount={
                role === 'ADMIN'
                  ? item.path === '/purchase-orders'
                    ? pendingOrdersCount
                    : item.path === '/registrations'
                    ? pendingRegistrationsCount
                    : undefined
                  : undefined
              }
            />
          ))}
        </nav>

        {/* Footer */}
        <div className="sf-sidebar-footer">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span className="sf-sidebar-status-dot" aria-hidden="true" />
              <span style={{ fontSize: 11, fontWeight: 600, color: '#334155' }}>
                Ledger: Synced
              </span>
            </div>
            <span className="sf-sidebar-version">{companyName} v2.0</span>
          </div>
          <span
            style={{
              padding: '2px 8px',
              borderRadius: 9999,
              fontSize: 10,
              fontWeight: 700,
              backgroundColor: '#ecfdf5',
              color: '#047857',
              border: '1px solid #a7f3d0',
            }}
          >
            PRO
          </span>
        </div>
      </aside>
    </>
  );
}

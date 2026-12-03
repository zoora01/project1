/**
 * Topbar — horizontal header inside the authenticated layout.
 *
 * Shows:
 * - Current page title (breadcrumb-style via usePageTitle hook or static)
 * - Authenticated user name + role_display
 * - Logout button
 *
 * All user data comes from AuthContext — nothing is hardcoded.
 */
import { useEffect, useState } from 'react';
import { LogOut, Menu } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import apiClient from '../../lib/apiClient';
import UserBadge from './UserBadge';
import NotificationBell from './NotificationBell';
import ThemeToggle from '../common/ThemeToggle';

interface Props {
  title?: string;
  onMenuClick?: () => void;
}

export default function Topbar({ title, onMenuClick }: Props) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [companyName, setCompanyName] = useState<string>('PT Wiragati Utama');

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

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <header className="sf-topbar">
      {/* Left: mobile menu button + brand pill + optional page title */}
      <div className="sf-topbar-left">
        {onMenuClick && (
          <button
            type="button"
            className="sf-mobile-menu-btn"
            onClick={onMenuClick}
            aria-label="Buka menu navigasi"
            title="Buka menu"
          >
            <Menu size={18} aria-hidden="true" />
          </button>
        )}
        <div className="sf-topbar-brand-pill">
          <span className="sf-topbar-brand-dot" aria-hidden="true" />
          <span className="sf-topbar-brand-name">SupplyFlow</span>
          <span className="sf-topbar-brand-tag">{companyName}</span>
        </div>
        {title && <h1 className="sf-topbar-title">{title}</h1>}
      </div>

      {/* Right: theme toggle + notifications + user info + logout */}
      <div className="sf-topbar-right">
        <ThemeToggle />
        <NotificationBell />
        {user && <UserBadge user={user} />}
        <button
          type="button"
          className="sf-topbar-logout"
          onClick={handleLogout}
          title="Keluar dari sistem"
          aria-label="Keluar dari sistem"
        >
          <LogOut size={15} aria-hidden="true" />
          <span>Keluar</span>
        </button>
      </div>
    </header>
  );
}

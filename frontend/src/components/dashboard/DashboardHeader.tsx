import { RefreshCw } from 'lucide-react';
import type { AuthUser } from '../../types/auth';
import { formatDateTime } from '../../lib/formatters';

interface Props {
  user: AuthUser;
  lastUpdated: Date | null;
  onRefresh: () => void;
  isRefreshing: boolean;
}

export default function DashboardHeader({
  user,
  lastUpdated,
  onRefresh,
  isRefreshing,
}: Props) {
  const orgName = user.restaurant?.name;

  return (
    <div className="sf-page-header">
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px', flexWrap: 'wrap' }}>
          <h2 className="sf-page-title">Dashboard Operasional</h2>
          <span className={`sf-role-badge sf-role-badge--${user.role.toLowerCase()}`}>
            <span className="sf-role-badge-dot" aria-hidden="true" />
            {user.role_display}
          </span>
        </div>
        <p className="sf-page-subtitle">
          Selamat datang, <strong>{user.name}</strong>
          {orgName ? ` • ${orgName}` : ''}
        </p>
      </div>

      <div className="sf-page-header-actions">
        {lastUpdated && (
          <span className="sf-timestamp-note">
            Diperbarui: {formatDateTime(lastUpdated.toISOString())}
          </span>
        )}
        <button
          type="button"
          className="sf-btn sf-btn--primary sf-btn--sm"
          onClick={onRefresh}
          disabled={isRefreshing}
          title="Segarkan data statistik"
        >
          <RefreshCw
            size={13}
            style={{
              animation: isRefreshing ? 'sf-spin 0.75s linear infinite' : 'none',
            }}
            aria-hidden="true"
          />
          <span>{isRefreshing ? 'Memuat...' : 'Segarkan Data'}</span>
        </button>
      </div>
    </div>
  );
}

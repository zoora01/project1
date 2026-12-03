import { User as UserIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { AuthUser, RoleName } from '../../types/auth';

interface Props {
  user: AuthUser;
}

const ROLE_CLASS: Record<RoleName, string> = {
  ADMIN: 'sf-role-dot--admin',
  RESTAURANT: 'sf-role-dot--restaurant',
};

export default function UserBadge({ user }: Props) {
  const navigate = useNavigate();

  return (
    <button
      type="button"
      className="sf-user-badge"
      onClick={() => navigate('/settings')}
      title="Buka Pengaturan Akun"
      style={{ cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left' }}
    >
      <div className="sf-user-avatar" aria-hidden="true">
        <UserIcon size={14} />
      </div>
      <div className="sf-user-info">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span className="sf-user-name">{user.name}</span>
          <span
            className={`sf-role-dot ${ROLE_CLASS[user.role] ?? ''}`}
            aria-hidden="true"
          />
        </div>
        <span className="sf-user-role">{user.role_display}</span>
      </div>
    </button>
  );
}

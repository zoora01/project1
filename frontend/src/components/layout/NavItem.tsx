/**
 * NavItem — single sidebar navigation link.
 *
 * Active state detected via react-router-dom `useMatch`.
 * Disabled items render as non-interactive span with a "Segera" badge.
 */
import { NavLink } from 'react-router-dom';
import type { NavItem as NavItemType } from './navConfig';

interface Props {
  item: NavItemType;
  badgeCount?: number;
}

export default function NavItem({ item, badgeCount }: Props) {
  const Icon = item.icon;

  if (item.disabled) {
    return (
      <div
        className="sf-nav-item sf-nav-item--disabled"
        title="Fitur ini belum tersedia"
        aria-disabled="true"
      >
        <Icon size={16} aria-hidden="true" />
        <span className="sf-nav-label">{item.label}</span>
        <span className="sf-nav-soon">Segera</span>
      </div>
    );
  }

  return (
    <NavLink
      to={item.path}
      className={({ isActive }) =>
        `sf-nav-item${isActive ? ' sf-nav-item--active' : ''}`
      }
      end
    >
      <Icon size={16} aria-hidden="true" />
      <span className="sf-nav-label">{item.label}</span>
      {badgeCount !== undefined && badgeCount > 0 && (
        <span
          style={{
            marginLeft: 'auto',
            backgroundColor: '#dc2626',
            color: '#ffffff',
            fontSize: 11,
            fontWeight: 700,
            padding: '1px 6px',
            borderRadius: 999,
            lineHeight: 1.4,
          }}
        >
          {badgeCount}
        </span>
      )}
    </NavLink>
  );
}

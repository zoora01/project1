import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  inCard?: boolean;
}

export default function EmptyState({
  icon,
  title,
  description,
  action,
  inCard = true,
}: EmptyStateProps) {
  return (
    <div className={inCard ? 'sf-empty-state-card' : 'sf-empty-state'}>
      <svg
        className="sf-empty-state__contour"
        viewBox="0 0 220 90"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M10 80 C 60 20, 150 20, 210 75"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeDasharray="4 4"
        />
        <path
          d="M30 85 C 75 40, 145 40, 190 82"
          stroke="currentColor"
          strokeWidth="1"
        />
      </svg>
      {icon && <div className="sf-empty-state__icon">{icon}</div>}
      <div className="sf-empty-state__title">{title}</div>
      {description && <p className="sf-empty-state__desc">{description}</p>}
      {action && <div style={{ marginTop: 14 }}>{action}</div>}
    </div>
  );
}


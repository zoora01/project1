import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  subtitle?: ReactNode;
  badge?: ReactNode;
  actions?: ReactNode;
}

export default function PageHeader({ title, subtitle, badge, actions }: PageHeaderProps) {
  return (
    <div className="sf-page-header">
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h1 className="sf-page-title">{title}</h1>
          {badge}
        </div>
        {subtitle && <p className="sf-page-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="sf-page-header-actions">{actions}</div>}
    </div>
  );
}


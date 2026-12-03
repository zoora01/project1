interface SkeletonProps {
  rows?: number;
  cards?: number;
}

export function SkeletonCards({ cards = 3 }: { cards?: number }) {
  return (
    <div className="sf-stats-grid--3">
      {Array.from({ length: cards }).map((_, idx) => (
        <div key={idx} className="sf-skeleton-card">
          <div className="sf-skeleton-line sf-skeleton-line--sm" />
          <div className="sf-skeleton-line sf-skeleton-line--lg" />
          <div className="sf-skeleton-line sf-skeleton-line--md" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonTable({ rows = 5 }: SkeletonProps) {
  return (
    <div className="sf-table-card" style={{ padding: 16 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} className="sf-skeleton-line" style={{ height: 36, width: '100%' }} />
        ))}
      </div>
    </div>
  );
}


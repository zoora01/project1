interface StatusBadgeProps {
  label: string;
  variant?: 'warning' | 'info' | 'primary' | 'success' | 'danger' | 'neutral';
  pulse?: boolean;
}

export default function StatusBadge({
  label,
  variant = 'neutral',
  pulse = false,
}: StatusBadgeProps) {
  return (
    <span className={`sf-badge sf-badge--${variant}`}>
      <span
        className={`sf-badge-dot${pulse ? ' sf-badge-dot--pulse' : ''}`}
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  );
}


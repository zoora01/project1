import type { ReactNode } from 'react';

export type StatCardVariant = 'orange' | 'emerald' | 'purple' | 'amber' | 'rose' | 'hero';

interface StatCardProps {
  label: string;
  value: string | number;
  pill?: string;
  caption: string;
  icon: ReactNode;
  variant?: StatCardVariant;
  isCurrency?: boolean;
}

const VARIANT_CLASS: Record<StatCardVariant, string> = {
  orange: 'sf-eco-card sf-eco-card--peach',
  emerald: 'sf-eco-card sf-eco-card--mint',
  purple: 'sf-eco-card sf-eco-card--lavender',
  amber: 'sf-eco-card sf-eco-card--amber',
  rose: 'sf-eco-card sf-eco-card--rose',
  hero: 'sf-eco-card sf-eco-card--hero',
};

const WAVE_STROKE: Record<StatCardVariant, string> = {
  orange: 'rgba(194, 65, 12, 0.28)',
  emerald: 'rgba(5, 150, 105, 0.28)',
  purple: 'rgba(126, 34, 206, 0.25)',
  amber: 'rgba(180, 83, 9, 0.26)',
  rose: 'rgba(190, 18, 60, 0.25)',
  hero: 'rgba(255, 255, 255, 0.18)',
};

export default function StatCard({
  label,
  value,
  pill,
  caption,
  icon,
  variant = 'emerald',
  isCurrency = false,
}: StatCardProps) {
  const isHero = variant === 'hero';

  return (
    <div className={VARIANT_CLASS[variant]}>
      <svg
        className="sf-eco-card__wave"
        viewBox="0 0 180 110"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M10 105 C 55 75, 110 85, 175 25"
          stroke={WAVE_STROKE[variant]}
          strokeWidth="1.75"
          strokeLinecap="round"
        />
        <path
          d="M35 110 C 80 82, 130 92, 185 45"
          stroke={WAVE_STROKE[variant]}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d="M65 112 C 105 90, 148 98, 190 65"
          stroke={WAVE_STROKE[variant]}
          strokeWidth="1.25"
          strokeLinecap="round"
        />
      </svg>

      <div className="sf-eco-card__top">
        <span className="sf-eco-card__label">{label}</span>
        <span className="sf-eco-card__icon" aria-hidden="true">
          {icon}
        </span>
      </div>

      <div className="sf-eco-card__mid">
        <span
          className={`sf-eco-card__value${isCurrency ? ' sf-eco-card__value--currency' : ''}`}
        >
          {value}
        </span>
        {!isHero && pill && <span className="sf-eco-card__pill">{pill}</span>}
      </div>

      {isHero ? (
        <div className="sf-eco-card__foot sf-eco-card__foot--split">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span className="sf-eco-card__dot" aria-hidden="true" />
            <span>{caption}</span>
          </span>
          {pill && <span className="sf-eco-card__pill">{pill}</span>}
        </div>
      ) : (
        <div className="sf-eco-card__foot">
          <span className="sf-eco-card__dot" aria-hidden="true" />
          <span>{caption}</span>
        </div>
      )}
    </div>
  );
}


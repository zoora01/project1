import { useState, useEffect } from 'react';
import {
  Apple,
  Beef,
  Carrot,
  Flame,
  Layers,
  Package,
  Salad,
  Wheat,
} from 'lucide-react';

interface Props {
  src?: string | null;
  alt: string;
  categorySlug?: string;
  categoryName?: string;
  size?: number; // width & height in px, default 84
  className?: string;
  style?: React.CSSProperties;
}

interface CategoryTheme {
  bg: string;
  border: string;
  color: string;
  tag: string;
  icon: typeof Apple;
}

function getCategoryTheme(slug?: string, name?: string): CategoryTheme {
  const normalized = (slug || name || '').toLowerCase();

  if (normalized.includes('buah')) {
    return {
      bg: '#fff7ed',
      border: '#fed7aa',
      color: '#ea580c',
      tag: 'Buah',
      icon: Apple,
    };
  }
  if (normalized.includes('daun') || normalized.includes('hijau') || normalized.includes('sayur')) {
    if (normalized.includes('umbi') || normalized.includes('bawang')) {
      return {
        bg: '#fefce8',
        border: '#fef08a',
        color: '#ca8a04',
        tag: 'Umbi',
        icon: Carrot,
      };
    }
    if (normalized.includes('jamur') || normalized.includes('spesial')) {
      return {
        bg: '#f5f3ff',
        border: '#ddd6fe',
        color: '#7c3aed',
        tag: 'Spesial',
        icon: Layers,
      };
    }
    return {
      bg: '#f0fdf4',
      border: '#bbf7d0',
      color: '#16a34a',
      tag: 'Sayur',
      icon: Salad,
    };
  }
  if (normalized.includes('umbi') || normalized.includes('bawang')) {
    return {
      bg: '#fefce8',
      border: '#fef08a',
      color: '#ca8a04',
      tag: 'Umbi',
      icon: Carrot,
    };
  }
  if (normalized.includes('cabe') || normalized.includes('tomat') || normalized.includes('rempah') || normalized.includes('bumbu')) {
    if (normalized.includes('pokok')) {
      return {
        bg: '#f8fafc',
        border: '#e2e8f0',
        color: '#475569',
        tag: 'Bahan Pokok',
        icon: Wheat,
      };
    }
    return {
      bg: '#fef2f2',
      border: '#fecaca',
      color: '#dc2626',
      tag: 'Rempah',
      icon: Flame,
    };
  }
  if (normalized.includes('jamur')) {
    return {
      bg: '#f5f3ff',
      border: '#ddd6fe',
      color: '#7c3aed',
      tag: 'Jamur',
      icon: Layers,
    };
  }
  if (normalized.includes('protein') || normalized.includes('daging') || normalized.includes('ayam') || normalized.includes('sapi') || normalized.includes('ikan')) {
    return {
      bg: '#fff1f2',
      border: '#fecdd3',
      color: '#e11d48',
      tag: 'Protein',
      icon: Beef,
    };
  }
  if (normalized.includes('pokok') || normalized.includes('dapur')) {
    return {
      bg: '#f8fafc',
      border: '#e2e8f0',
      color: '#475569',
      tag: 'Bahan Pokok',
      icon: Wheat,
    };
  }

  return {
    bg: '#f8fafc',
    border: '#e2e8f0',
    color: '#64748b',
    tag: 'Komoditas',
    icon: Package,
  };
}

export default function CommodityImage({
  src,
  alt,
  categorySlug,
  categoryName,
  size = 100,
  className = '',
  style,
}: Props) {
  const [imgError, setImgError] = useState(false);

  // Reset error when src changes
  useEffect(() => {
    setImgError(false);
  }, [src]);

  const hasValidImage = Boolean(src && !imgError);
  const theme = getCategoryTheme(categorySlug, categoryName);
  const IconComponent = theme.icon;

  const iconSize = Math.max(20, Math.round(size * 0.36));

  return (
    <div
      className={`sf-commodity-image-box ${className}`}
      style={{
        width: size,
        minWidth: size,
        height: size,
        aspectRatio: '1 / 1',
        borderRadius: 'var(--sf-radius)',
        overflow: 'hidden',
        border: `1px solid ${hasValidImage ? 'var(--sf-border)' : theme.border}`,
        backgroundColor: hasValidImage ? 'var(--sf-surface-well)' : theme.bg,
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        padding: 0,
        ...style,
      }}
    >
      {hasValidImage ? (
        <img
          src={src!}
          alt={alt}
          onError={() => setImgError(true)}
          loading="lazy"
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: 'block',
          }}
        />
      ) : (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: size > 64 ? '4px' : '2px',
            width: '100%',
            height: '100%',
            padding: '4px',
            textAlign: 'center',
            userSelect: 'none',
          }}
          title={`${alt} (${theme.tag})`}
        >
          <IconComponent size={iconSize} style={{ color: theme.color, flexShrink: 0 }} />
          {size > 64 && (
            <span
              style={{
                fontSize: size > 90 ? '10.5px' : '9px',
                fontWeight: 700,
                color: theme.color,
                textTransform: 'uppercase',
                letterSpacing: '0.4px',
                lineHeight: 1,
                maxWidth: '90%',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {theme.tag}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

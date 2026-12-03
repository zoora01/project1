import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
export type ButtonSize = 'sm' | 'md';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  loading?: boolean;
  loadingText?: string;
}

export default function Button({
  variant = 'primary',
  size = 'md',
  icon,
  loading = false,
  loadingText = 'Memproses...',
  disabled,
  className = '',
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  const variantClass = `sf-btn--${variant}`;
  const sizeClass = size === 'sm' ? 'sf-btn--sm' : 'sf-btn--md';

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`sf-btn ${variantClass} ${sizeClass} ${className}`.trim()}
      {...rest}
    >
      {loading ? (
        <>
          <span className="sf-btn-spinner" aria-hidden="true" />
          <span>{loadingText}</span>
        </>
      ) : (
        <>
          {icon && <span style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>{icon}</span>}
          {children && <span>{children}</span>}
        </>
      )}
    </button>
  );
}


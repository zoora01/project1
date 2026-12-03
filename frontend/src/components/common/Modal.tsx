import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: 'default' | 'lg' | 'xl';
}

export default function Modal({
  isOpen,
  onClose,
  title,
  children,
  footer,
  size = 'default',
}: Props) {
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const sizeClass =
    size === 'xl'
      ? 'sf-modal-container--xl'
      : size === 'lg'
        ? 'sf-modal-container--lg'
        : '';

  return createPortal(
    <div className="sf-modal-overlay" onClick={onClose} role="dialog" aria-modal="true">
      <div
        className={`sf-modal-container ${sizeClass}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sf-modal-header">
          <h3 className="sf-modal-title">{title}</h3>
          <button
            type="button"
            className="sf-modal-close-btn"
            onClick={onClose}
            aria-label="Tutup"
            title="Tutup dialog"
          >
            <X size={18} />
          </button>
        </div>

        <div className="sf-modal-body">{children}</div>

        {footer && <div className="sf-modal-footer">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { PaginationMeta } from '../../types/product';

interface Props {
  meta: PaginationMeta;
  onPageChange: (page: number) => void;
  isLoading?: boolean;
}

export default function Pagination({ meta, onPageChange, isLoading = false }: Props) {
  const { current_page, last_page, per_page, total } = meta;

  if (total === 0) return null;

  const start = (current_page - 1) * per_page + 1;
  const end = Math.min(current_page * per_page, total);

  // Generate page numbers to show (max 5 buttons)
  const getPageNumbers = () => {
    const pages: (number | string)[] = [];
    if (last_page <= 5) {
      for (let i = 1; i <= last_page; i++) pages.push(i);
    } else {
      if (current_page <= 3) {
        pages.push(1, 2, 3, 4, '...', last_page);
      } else if (current_page >= last_page - 2) {
        pages.push(1, '...', last_page - 3, last_page - 2, last_page - 1, last_page);
      } else {
        pages.push(1, '...', current_page - 1, current_page, current_page + 1, '...', last_page);
      }
    }
    return pages;
  };

  return (
    <div className="sf-pagination">
      <div className="sf-pagination-info">
        Menampilkan <strong>{start}–{end}</strong> dari total <strong>{total}</strong> data
      </div>

      <div className="sf-pagination-controls">
        <button
          type="button"
          className="sf-pagination-btn"
          disabled={current_page <= 1 || isLoading}
          onClick={() => onPageChange(current_page - 1)}
          aria-label="Halaman sebelumnya"
          title="Halaman sebelumnya"
        >
          <ChevronLeft size={16} />
        </button>

        {getPageNumbers().map((p, idx) => {
          if (p === '...') {
            return (
              <span key={`dots-${idx}`} style={{ padding: '0 4px', color: 'var(--sf-text-muted)' }}>
                ...
              </span>
            );
          }

          const pageNum = Number(p);
          const isActive = pageNum === current_page;

          return (
            <button
              key={`page-${pageNum}`}
              type="button"
              className={`sf-pagination-btn ${isActive ? 'sf-pagination-btn--active' : ''}`}
              disabled={isLoading || isActive}
              onClick={() => onPageChange(pageNum)}
            >
              {pageNum}
            </button>
          );
        })}

        <button
          type="button"
          className="sf-pagination-btn"
          disabled={current_page >= last_page || isLoading}
          onClick={() => onPageChange(current_page + 1)}
          aria-label="Halaman berikutnya"
          title="Halaman berikutnya"
        >
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}

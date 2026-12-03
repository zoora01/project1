/**
 * Formatting utilities for SupplyFlow.
 * Professional Indonesian locale formatting for B2B procurement.
 */

/**
 * Format numeric value to Indonesian Rupiah (IDR).
 * Example: 4100000 -> "Rp 4.100.000"
 */
export function formatCurrency(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || isNaN(amount)) {
    return 'Rp 0';
  }
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Format compact currency for charts & compact badges.
 * Example: 1500000 -> "Rp 1,5 jt", 500000 -> "Rp 500 rb"
 */
export function formatCompactCurrency(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || isNaN(amount)) {
    return 'Rp 0';
  }
  if (Math.abs(amount) >= 1_000_000_000) {
    return `Rp ${(amount / 1_000_000_000).toFixed(1)} M`;
  }
  if (Math.abs(amount) >= 1_000_000) {
    return `Rp ${(amount / 1_000_000).toFixed(1)} jt`;
  }
  if (Math.abs(amount) >= 1_000) {
    return `Rp ${(amount / 1_000).toFixed(0)} rb`;
  }
  return `Rp ${amount}`;
}

/**
 * Format numeric integer or decimal quantity.
 * Example: 15 -> "15", 15.5 -> "15,5"
 */
export function formatQuantity(quantity: number | null | undefined): string {
  if (quantity === null || quantity === undefined || isNaN(quantity)) {
    return '0';
  }
  return new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 2,
  }).format(quantity);
}

/**
 * Format standard date string (YYYY-MM-DD or ISO).
 * Example: "2026-10-07" -> "07 Okt 2026"
 */
export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(d);
  } catch {
    return dateStr;
  }
}

/**
 * Format date time with hours and minutes.
 * Example: "2026-10-07T14:54:07+00:00" -> "07 Okt 2026, 21:54"
 */
export function formatDateTime(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return dateStr;
  }
}

export type StatusBadgeVariant =
  | 'warning'
  | 'info'
  | 'primary'
  | 'success'
  | 'danger'
  | 'neutral';

export interface StatusBadgeInfo {
  label: string;
  variant: StatusBadgeVariant;
}

/**
 * Map Purchase Order status to human-readable label and badge style.
 */
export function getPOStatusInfo(status: string | null | undefined): StatusBadgeInfo {
  switch (status?.toUpperCase()) {
    case 'DRAFT':
      return { label: 'Draf', variant: 'neutral' };
    case 'SUBMITTED':
      return { label: 'Menunggu Konfirmasi', variant: 'warning' };
    case 'CONFIRMED':
      return { label: 'Dikonfirmasi', variant: 'info' };
    case 'PROCESSING':
      return { label: 'Diproses Gudang', variant: 'primary' };
    case 'SHIPPED':
      return { label: 'Dikirim', variant: 'info' };
    case 'RECEIVED':
      return { label: 'Diterima Restoran', variant: 'success' };
    case 'COMPLETED':
      return { label: 'Selesai', variant: 'success' };
    case 'CANCELLED':
      return { label: 'Dibatalkan', variant: 'neutral' };
    case 'REJECTED':
      return { label: 'Ditolak', variant: 'danger' };
    default:
      return { label: status || '—', variant: 'neutral' };
  }
}

/**
 * Map Shipment status to human-readable label and badge style.
 */
export function getShipmentStatusInfo(status: string | null | undefined): StatusBadgeInfo {
  switch (status?.toUpperCase()) {
    case 'PREPARING':
      return { label: 'Persiapan', variant: 'warning' };
    case 'IN_TRANSIT':
      return { label: 'Dalam Perjalanan', variant: 'primary' };
    case 'ARRIVED':
      return { label: 'Tiba di Lokasi', variant: 'success' };
    default:
      return { label: status || '—', variant: 'neutral' };
  }
}

/**
 * Map Goods Receipt overall condition to human-readable label and badge style.
 */
export function getGoodsReceiptConditionInfo(condition: string | null | undefined): StatusBadgeInfo {
  switch (condition?.toUpperCase()) {
    case 'GOOD':
      return { label: 'Sesuai (Baik)', variant: 'success' };
    case 'ISSUES_FOUND':
      return { label: 'Ada Kendala / Rusak', variant: 'warning' };
    default:
      return { label: condition || '—', variant: 'neutral' };
  }
}

/**
 * Map stock status to human-readable label and badge style.
 */
export function getStockStatusInfo(status: string | null | undefined): StatusBadgeInfo {
  switch (status?.toUpperCase()) {
    case 'OUT_OF_STOCK':
      return { label: 'Habis Stok', variant: 'danger' };
    case 'LOW_STOCK':
      return { label: 'Stok Menipis', variant: 'warning' };
    case 'IN_STOCK':
      return { label: 'Tersedia', variant: 'success' };
    default:
      return { label: status || '—', variant: 'neutral' };
  }
}

/**
 * Map Payment status to human-readable label and badge style.
 */
export function getPaymentStatusInfo(status: string | null | undefined): StatusBadgeInfo {
  switch (status?.toUpperCase()) {
    case 'UNPAID':
      return { label: 'Belum Dibayar', variant: 'neutral' };
    case 'PENDING_VERIFICATION':
      return { label: 'Menunggu Verifikasi', variant: 'warning' };
    case 'PAID':
      return { label: 'Lunas Terverifikasi', variant: 'success' };
    case 'REJECTED':
      return { label: 'Pembayaran Ditolak', variant: 'danger' };
    default:
      return { label: status || '—', variant: 'neutral' };
  }
}

/**
 * Human readable payment method label.
 */
export function getPaymentMethodLabel(method: string | null | undefined): string {
  switch (method?.toUpperCase()) {
    case 'BANK_TRANSFER':
      return 'Transfer Bank';
    case 'CASH':
      return 'Tunai (Cash)';
    case 'E_WALLET':
      return 'Dompet Digital';
    default:
      return method || '—';
  }
}

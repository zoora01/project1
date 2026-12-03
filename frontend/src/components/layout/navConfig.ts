/**
 * navConfig — role-based navigation menu definitions.
 *
 * Items that are not yet implemented are marked `disabled: true`.
 * Routing paths must match routes defined in App.tsx.
 */
import type { LucideIcon } from 'lucide-react';
import {
  BarChart2,
  BookOpen,
  ClipboardList,
  CreditCard,
  FileText,
  History,
  Package,
  ReceiptText,
  Settings,
  ShoppingCart,
  Truck,
  UserPlus,
  Warehouse,
} from 'lucide-react';
import type { RoleName } from '../../types/auth';

export interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
  /** True if the page has not been built yet — shown as disabled placeholder */
  disabled?: boolean;
}

const ADMIN_NAV: NavItem[] = [
  { label: 'Dashboard', path: '/dashboard', icon: BarChart2 },
  { label: 'Pendaftaran Masuk', path: '/registrations', icon: UserPlus },
  { label: 'Produk', path: '/products', icon: Package },
  { label: 'Inventori', path: '/inventory', icon: Warehouse },
  { label: 'Purchase Orders', path: '/purchase-orders', icon: ShoppingCart },
  { label: 'Penerimaan Barang', path: '/goods-receipts', icon: ReceiptText },
  { label: 'Pembayaran', path: '/payments', icon: CreditCard },
  { label: 'Laporan', path: '/reports', icon: FileText },
  { label: 'Log Aktivitas', path: '/activity-logs', icon: History },
  { label: 'Pengaturan', path: '/settings', icon: Settings },
];

const RESTAURANT_NAV: NavItem[] = [
  { label: 'Dashboard', path: '/dashboard', icon: BarChart2 },
  { label: 'Katalog', path: '/catalog', icon: BookOpen },
  { label: 'Purchase Orders', path: '/purchase-orders', icon: ClipboardList },
  { label: 'Status Pengiriman', path: '/shipments', icon: Truck },
  { label: 'Penerimaan Barang', path: '/goods-receipts', icon: ReceiptText },
  { label: 'Pembayaran', path: '/payments', icon: CreditCard },
  { label: 'Laporan', path: '/reports', icon: FileText },
  { label: 'Pengaturan', path: '/settings', icon: Settings },
];

export const NAV_CONFIG: Record<RoleName, NavItem[]> = {
  ADMIN: ADMIN_NAV,
  RESTAURANT: RESTAURANT_NAV,
};

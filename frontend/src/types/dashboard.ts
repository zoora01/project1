/**
 * Dashboard domain type definitions for SupplyFlow.
 * Matches backend responses from GET /api/dashboard/stats.
 */
import type { RoleName } from './auth';

export interface DashboardItemDetail {
  id: number;
  supplier_product_id: number;
  item_name_snapshot: string;
  unit_price_at_order: number;
  unit: string;
  ordered_quantity: number;
  confirmed_quantity: number | null;
  subtotal_price: number;
  item_notes: string | null;
}

export interface DashboardPurchaseOrder {
  id: number;
  po_number: string;
  restaurant_id: number;
  restaurant_name: string | null;
  supplier_id: number;
  supplier_name: string | null;
  order_date: string | null;
  expected_delivery_date: string | null;
  status: string;
  subtotal_amount: number;
  tax_amount: number;
  shipping_cost: number;
  total_amount: number;
  notes: string | null;
  rejection_reason: string | null;
  items: DashboardItemDetail[];
  created_at: string | null;
}

export interface DashboardSupplierProduct {
  id: number;
  supplier_id: number;
  supplier_name: string | null;
  product_id: number;
  sku: string;
  name: string;
  category_id: number;
  category_name: string;
  category_slug: string;
  unit: string;
  stock_unit: string;
  unit_price: number;
  physical_stock: number;
  reserved_stock: number;
  available_stock: number;
  minimum_stock: number;
  perishability: string;
  stock_status: string;
  is_active: boolean;
  description: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface DashboardActivityLog {
  id: number;
  user_id: number;
  action: string;
  subject_type: string;
  subject_id: number;
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
  updated_at: string;
  user: {
    id: number;
    role_id: number;
    name: string;
    email: string;
    phone_number: string | null;
    is_active: boolean;
  } | null;
}

export interface SupplierMetrics {
  new_orders: number;
  processing_orders: number;
  shipped_orders: number;
  pending_payments: number;
  active_products: number;
  low_stock_count: number;
  out_of_stock_count: number;
  monthly_sales: number;
  receivables: number;
}

export interface SupplierDashboardData {
  metrics: SupplierMetrics;
  actionable_orders: DashboardPurchaseOrder[];
  low_stock_items: DashboardSupplierProduct[];
}

export interface RestaurantMetrics {
  active_orders: number;
  in_transit_orders: number;
  need_payment_orders: number;
  monthly_spend: number;
}

export interface RestaurantDashboardData {
  metrics: RestaurantMetrics;
  recent_orders: DashboardPurchaseOrder[];
}

export interface AdminMetrics {
  total_users: number;
  total_restaurants: number;
  total_suppliers: number;
  total_products: number;
  total_orders: number;
  total_volume: number;
}

export interface AdminDashboardData {
  metrics: AdminMetrics;
  recent_logs: DashboardActivityLog[];
  recent_orders: DashboardPurchaseOrder[];
}

export type DashboardDataPayload =
  | { role: 'RESTAURANT'; data: RestaurantDashboardData }
  | { role: 'ADMIN'; data: AdminDashboardData };

export interface RawDashboardResponse {
  success: boolean;
  role: RoleName;
  data: RestaurantDashboardData | AdminDashboardData;
}

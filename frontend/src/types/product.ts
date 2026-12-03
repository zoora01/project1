/**
 * Product, Category, and Supplier Product types for SupplyFlow.
 */

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  products_count?: number;
  is_active: boolean;
}

export type PerishabilityLevel = 'high' | 'medium' | 'low';

export interface MasterProduct {
  id: number;
  category_id: number;
  category_name?: string;
  category_slug?: string;
  name: string;
  default_unit: string;
  perishability: PerishabilityLevel;
  description: string | null;
  image_path?: string | null;
  image_url: string | null;
  is_active: boolean;
  supplier_products_count?: number;
  created_at?: string;
  updated_at?: string;
}

export type StockStatus = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'INACTIVE';

export interface SupplierProduct {
  id: number;
  supplier_id: number;
  supplier_name?: string;
  product_id: number;
  sku: string;
  name: string;
  category_id: number;
  category_name?: string;
  category_slug?: string;
  unit: string;
  stock_unit: string;
  unit_price: number;
  physical_stock: number;
  reserved_stock: number;
  available_stock: number;
  minimum_stock: number;
  perishability: string;
  stock_status: StockStatus | string;
  is_active: boolean;
  description: string | null;
  image_url?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface InventoryLog {
  id: number;
  supplier_product_id: number;
  product_name?: string;
  sku?: string;
  transaction_type: 'RESTOCK' | 'RESERVED' | 'RELEASE_RESERVED' | 'SHIPMENT_OUT' | 'MANUAL_ADJUSTMENT' | string;
  quantity_change: number;
  physical_stock_before: number;
  physical_stock_after: number;
  reserved_stock_before: number;
  reserved_stock_after: number;
  reference_number: string | null;
  notes: string | null;
  created_by_name: string | null;
  created_at: string;
}

export interface PaginationMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: PaginationMeta;
}

export interface PriceHistory {
  id: number;
  supplier_product_id: number;
  old_price: number;
  new_price: number;
  difference: number;
  percentage_change: number;
  notes: string | null;
  changed_by: number | null;
  changed_by_name: string | null;
  created_at: string;
  created_at_formatted: string | null;
}

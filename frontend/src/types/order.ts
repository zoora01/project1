/**
 * Purchase Order types for SupplyFlow.
 */

export interface PurchaseOrderItem {
  id?: number;
  supplier_product_id: number;
  sku?: string;
  item_sku_snapshot?: string;
  item_name_snapshot: string;
  image_url?: string | null;
  category_name?: string;
  category_slug?: string;
  unit_price_at_order: number;
  unit: string;
  available_stock?: number;
  ordered_quantity: number;
  confirmed_quantity?: number | null;
  subtotal_price: number;
  item_notes?: string | null;
}

export type POStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'CONFIRMED'
  | 'PROCESSING'
  | 'SHIPPED'
  | 'RECEIVED'
  | 'COMPLETED'
  | 'REJECTED'
  | 'CANCELLED';

export interface OrderConfirmationData {
  id: number;
  confirmed_by_user_id: number | null;
  confirmed_by_name?: string;
  is_auto_confirmed?: boolean;
  confirmation_type: 'FULL_APPROVAL' | 'PARTIAL_APPROVAL' | 'REJECTION' | string;
  confirmation_date: string;
  notes?: string | null;
}

export interface ShipmentItemData {
  id: number;
  purchase_order_item_id: number;
  item_name?: string;
  sku?: string;
  unit?: string;
  shipped_quantity: number;
}

export interface ShipmentData {
  id: number;
  shipment_number: string;
  shipping_date: string;
  courier_name?: string | null;
  driver_name?: string | null;
  vehicle_number?: string | null;
  status: string;
  shipping_notes?: string | null;
  created_at?: string;
  items?: ShipmentItemData[];
}

export interface PurchaseOrder {
  id: number;
  po_number: string;
  restaurant_id: number;
  restaurant_name?: string;
  supplier_id: number;
  supplier_name?: string;
  order_date: string;
  expected_delivery_date: string | null;
  delivery_address?: string | null;
  status: POStatus | string;
  stock_availability?: 'SUFFICIENT' | 'PARTIAL' | 'INSUFFICIENT' | string;
  subtotal_amount: number;
  tax_amount: number;
  shipping_cost: number;
  total_amount: number;
  notes: string | null;
  rejection_reason?: string | null;
  items: PurchaseOrderItem[];
  confirmation?: OrderConfirmationData | null;
  shipments?: ShipmentData[];
  created_at?: string;
}

export interface CartItem {
  supplier_product_id: number;
  product_name: string;
  sku: string;
  category_name?: string;
  category_slug?: string;
  image_url?: string | null;
  unit_price: number;
  unit: string;
  ordered_quantity: number;
  available_stock: number;
  item_notes?: string;
  supplier_id: number;
  supplier_name?: string;
}

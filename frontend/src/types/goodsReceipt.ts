/**
 * Goods Receipt types for SupplyFlow Step 7.
 */

export type GoodsReceiptCondition = 'GOOD' | 'ISSUES_FOUND';

export interface GoodsReceiptItem {
  id: number;
  goods_receipt_id: number;
  purchase_order_item_id: number;
  item_name: string;
  unit: string;
  unit_price: number;
  ordered_qty: number;
  shipped_qty: number;
  received_good_qty: number;
  received_damaged_qty: number;
  received_missing_qty: number;
  payable_item_amount: number;
  damage_reason?: string | null;
  evidence_photo_url?: string | null;
  created_at?: string;
}

export interface GoodsReceipt {
  id: number;
  gr_number: string;
  purchase_order_id: number;
  po_number?: string;
  shipment_id?: number;
  shipment_number?: string;
  courier_name?: string;
  tracking_number?: string;
  restaurant_id?: number;
  restaurant_name?: string;
  supplier_id?: number;
  supplier_name?: string;
  received_date: string;
  received_by_user_id: number;
  received_by_user_name?: string;
  overall_condition: GoodsReceiptCondition;
  final_payable_amount: number;
  general_notes?: string | null;
  items: GoodsReceiptItem[];
  po_status?: string;
  created_at?: string;
  updated_at?: string;
}

export interface PendingShipmentItem {
  id: number;
  purchase_order_item_id: number;
  item_name: string;
  unit: string;
  unit_price: number;
  ordered_qty: number;
  shipped_qty: number;
}

export interface PendingShipment {
  id: number;
  shipment_number: string;
  shipping_date?: string;
  courier_name: string;
  vehicle_number?: string | null;
  driver_name?: string | null;
  tracking_number?: string | null;
  status: string;
  purchase_order_id: number;
  po_number: string;
  restaurant_name?: string;
  supplier_name?: string;
  items: PendingShipmentItem[];
}

export interface GoodsReceiptItemInput {
  purchase_order_item_id: number;
  received_good_qty: number;
  received_damaged_qty: number;
  received_missing_qty: number;
  damage_reason?: string;
  evidence_photo_url?: string;
}

export interface CreateGoodsReceiptPayload {
  shipment_id: number;
  received_date: string;
  general_notes?: string;
  items: GoodsReceiptItemInput[];
}

/**
 * Shipment types for SupplyFlow Step 6.
 */

export type ShipmentStatus = 'PREPARING' | 'IN_TRANSIT' | 'ARRIVED';

export interface ShipmentItem {
  id: number;
  purchase_order_item_id: number;
  supplier_product_id?: number;
  item_name_snapshot: string;
  unit: string;
  ordered_quantity: number;
  confirmed_quantity?: number | null;
  shipped_quantity: number;
  unit_price: number;
  subtotal_price: number;
}

export interface Shipment {
  id: number;
  shipment_number: string;
  purchase_order_id: number;
  purchase_order_number?: string;
  restaurant_id?: number;
  restaurant_name?: string;
  supplier_id?: number;
  supplier_name?: string;
  shipping_date: string;
  courier_name: string;
  vehicle_number?: string | null;
  driver_name?: string | null;
  tracking_number?: string | null;
  estimated_arrival?: string | null;
  status: ShipmentStatus;
  shipping_notes?: string | null;
  items: ShipmentItem[];
  created_at?: string;
  updated_at?: string;
}

/** PO item with remaining quantity for shipment creation form */
export interface ReadyOrderItem {
  id: number;
  supplier_product_id?: number;
  item_name_snapshot: string;
  unit: string;
  ordered_quantity: number;
  confirmed_quantity: number;
  already_shipped_quantity: number;
  remaining_quantity: number;
  unit_price: number;
}

/** Confirmed PO ready for shipment */
export interface ReadyOrder {
  id: number;
  po_number: string;
  restaurant_id: number;
  restaurant_name?: string;
  order_date?: string;
  expected_delivery_date?: string;
  status: string;
  notes?: string | null;
  items: ReadyOrderItem[];
}

/** Payload for creating a new shipment */
export interface CreateShipmentPayload {
  purchase_order_id: number;
  shipping_date: string;
  courier_name: string;
  vehicle_number?: string;
  driver_name?: string;
  tracking_number?: string;
  estimated_arrival?: string;
  status?: 'PREPARING' | 'IN_TRANSIT';
  shipping_notes?: string;
  items: {
    purchase_order_item_id: number;
    shipped_quantity: number;
  }[];
}

<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PurchaseOrderResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        // Compute stock availability summary for SUBMITTED orders (or general reference)
        $stockAvailability = 'SUFFICIENT';
        if ($this->items && $this->items->count() > 0) {
            $allSufficient = true;
            $anyAvailable = false;
            foreach ($this->items as $item) {
                $avail = (float)($item->supplierProduct?->available_stock ?? 0);
                $req = (float)$item->ordered_quantity;
                if ($avail > 0) {
                    $anyAvailable = true;
                }
                if ($avail < $req) {
                    $allSufficient = false;
                }
            }
            if ($allSufficient) {
                $stockAvailability = 'SUFFICIENT';
            } elseif ($anyAvailable) {
                $stockAvailability = 'PARTIAL';
            } else {
                $stockAvailability = 'INSUFFICIENT';
            }
        }

        return [
            'id' => $this->id,
            'po_number' => $this->po_number,
            'restaurant_id' => $this->restaurant_id,
            'restaurant_name' => $this->restaurant?->name,
            'supplier_id' => $this->supplier_id,
            'supplier_name' => $this->supplier?->name,
            'order_date' => $this->order_date?->format('Y-m-d'),
            'expected_delivery_date' => $this->expected_delivery_date?->format('Y-m-d'),
            'delivery_address' => $this->delivery_address ?? ($this->restaurant?->address . ($this->restaurant?->city ? ', ' . $this->restaurant?->city : '')),
            'status' => $this->status,
            'stock_availability' => $stockAvailability,
            'subtotal_amount' => (float)$this->subtotal_amount,
            'tax_amount' => (float)$this->tax_amount,
            'shipping_cost' => (float)$this->shipping_cost,
            'total_amount' => (float)$this->total_amount,
            'notes' => $this->notes,
            'rejection_reason' => $this->rejection_reason,
            'items' => $this->items ? $this->items->map(function ($item) {
                return [
                    'id' => $item->id,
                    'supplier_product_id' => $item->supplier_product_id,
                    'sku' => $item->item_sku_snapshot ?? $item->supplierProduct?->sku,
                    'item_name_snapshot' => $item->item_name_snapshot,
                    'image_url' => $item->supplierProduct?->image_url ?? $item->supplierProduct?->product?->image_url,
                    'category_name' => $item->supplierProduct?->product?->category?->name,
                    'category_slug' => $item->supplierProduct?->product?->category?->slug,
                    'unit_price_at_order' => (float)$item->unit_price_at_order,
                    'unit' => $item->unit,
                    'available_stock' => (float)($item->supplierProduct?->available_stock ?? 0),
                    'ordered_quantity' => (float)$item->ordered_quantity,
                    'confirmed_quantity' => $item->confirmed_quantity !== null ? (float)$item->confirmed_quantity : null,
                    'subtotal_price' => (float)$item->subtotal_price,
                    'item_notes' => $item->item_notes,
                ];
            }) : [],
            'confirmation' => $this->confirmation ? [
                'id' => $this->confirmation->id,
                'confirmed_by_user_id' => $this->confirmation->confirmed_by_user_id,
                'confirmed_by_name' => $this->confirmation->is_auto_confirmed
                    ? 'Sistem Otomatis'
                    : ($this->confirmation->confirmedByUser?->name ?? 'Admin'),
                'is_auto_confirmed' => (bool)$this->confirmation->is_auto_confirmed,
                'confirmation_type' => $this->confirmation->confirmation_type,
                'confirmation_date' => $this->confirmation->confirmation_date?->toIso8601String(),
                'notes' => $this->confirmation->notes,
            ] : null,
            'shipments' => $this->shipments ? $this->shipments->map(function ($s) {
                return [
                    'id' => $s->id,
                    'shipment_number' => $s->shipment_number,
                    'shipping_date' => $s->shipping_date?->format('Y-m-d H:i:s'),
                    'courier_name' => $s->courier_name,
                    'driver_name' => $s->driver_name,
                    'vehicle_number' => $s->vehicle_number,
                    'status' => $s->status,
                    'shipping_notes' => $s->shipping_notes,
                    'created_at' => $s->created_at?->toIso8601String(),
                    'items' => $s->items ? $s->items->map(function ($si) {
                        return [
                            'id' => $si->id,
                            'purchase_order_item_id' => $si->purchase_order_item_id,
                            'item_name' => $si->purchaseOrderItem?->item_name_snapshot,
                            'sku' => $si->purchaseOrderItem?->item_sku_snapshot ?? $si->purchaseOrderItem?->supplierProduct?->sku,
                            'unit' => $si->purchaseOrderItem?->unit,
                            'shipped_quantity' => (float)$si->shipped_quantity,
                        ];
                    }) : [],
                ];
            }) : [],
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}

<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ShipmentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $po = $this->purchaseOrder;

        return [
            'id' => $this->id,
            'shipment_number' => $this->shipment_number,
            'purchase_order_id' => $this->purchase_order_id,
            'purchase_order_number' => $po?->po_number,
            'restaurant_id' => $po?->restaurant_id,
            'restaurant_name' => $po?->restaurant?->name,
            'supplier_id' => $po?->supplier_id,
            'supplier_name' => $po?->supplier?->name,
            'shipping_date' => $this->shipping_date?->format('Y-m-d H:i:s'),
            'courier_name' => $this->courier_name,
            'vehicle_number' => $this->vehicle_number,
            'driver_name' => $this->driver_name,
            'tracking_number' => $this->tracking_number,
            'estimated_arrival' => $this->estimated_arrival?->format('Y-m-d H:i:s'),
            'status' => $this->status,
            'shipping_notes' => $this->shipping_notes,
            'items' => $this->items ? $this->items->map(function ($item) {
                $poi = $item->purchaseOrderItem;
                $shippedQty = (float)$item->shipped_quantity;
                $unitPrice = (float)($poi?->unit_price_at_order ?? 0);

                return [
                    'id' => $item->id,
                    'purchase_order_item_id' => $item->purchase_order_item_id,
                    'supplier_product_id' => $poi?->supplier_product_id,
                    'item_name_snapshot' => $poi?->item_name_snapshot ?? 'Komoditas',
                    'unit' => $poi?->unit ?? 'Kg',
                    'ordered_quantity' => (float)($poi?->ordered_quantity ?? 0),
                    'confirmed_quantity' => $poi?->confirmed_quantity !== null ? (float)$poi->confirmed_quantity : null,
                    'shipped_quantity' => $shippedQty,
                    'unit_price' => $unitPrice,
                    'subtotal_price' => $shippedQty * $unitPrice,
                ];
            }) : [],
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}

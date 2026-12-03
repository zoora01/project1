<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class GoodsReceiptResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $po = $this->purchaseOrder;
        $shipment = $this->shipment;

        return [
            'id' => $this->id,
            'gr_number' => $this->gr_number,
            'purchase_order_id' => $this->purchase_order_id,
            'po_number' => $po?->po_number,
            'shipment_id' => $this->shipment_id,
            'shipment_number' => $shipment?->shipment_number,
            'courier_name' => $shipment?->courier_name,
            'tracking_number' => $shipment?->tracking_number,
            'restaurant_id' => $po?->restaurant_id,
            'restaurant_name' => $po?->restaurant?->name,
            'supplier_id' => $po?->supplier_id,
            'supplier_name' => $po?->supplier?->name,
            'received_date' => $this->received_date?->toISOString(),
            'received_by_user_id' => $this->received_by_user_id,
            'received_by_user_name' => $this->receivedByUser?->name,
            'overall_condition' => $this->overall_condition,
            'final_payable_amount' => (float)$this->final_payable_amount,
            'general_notes' => $this->general_notes,
            'items' => GoodsReceiptItemResource::collection($this->whenLoaded('items')),
            'po_status' => $po?->status,
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}

<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class GoodsReceiptItemResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $poi = $this->purchaseOrderItem;
        $unitPrice = (float)($poi?->unit_price_at_order ?? 0);
        $goodQty = (float)$this->received_good_qty;
        $payableItemAmount = round($goodQty * $unitPrice, 2);

        return [
            'id' => $this->id,
            'goods_receipt_id' => $this->goods_receipt_id,
            'purchase_order_item_id' => $this->purchase_order_item_id,
            'item_name' => $poi?->item_name_snapshot ?? 'Item',
            'unit' => $poi?->unit ?? 'kg',
            'unit_price' => $unitPrice,
            'ordered_qty' => (float)$this->ordered_qty,
            'shipped_qty' => (float)$this->shipped_qty,
            'received_good_qty' => $goodQty,
            'received_damaged_qty' => (float)$this->received_damaged_qty,
            'received_missing_qty' => (float)$this->received_missing_qty,
            'payable_item_amount' => $payableItemAmount,
            'damage_reason' => $this->damage_reason,
            'evidence_photo_url' => $this->evidence_photo_url,
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}

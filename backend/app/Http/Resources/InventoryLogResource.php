<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class InventoryLogResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'supplier_product_id' => $this->supplier_product_id,
            'product_name' => $this->supplierProduct?->product?->name,
            'sku' => $this->supplierProduct?->sku,
            'unit' => $this->supplierProduct?->unit,
            'transaction_type' => $this->transaction_type,
            'quantity_change' => (float)$this->quantity_change,
            'physical_stock_before' => (float)$this->physical_stock_before,
            'physical_stock_after' => (float)$this->physical_stock_after,
            'reserved_stock_before' => (float)$this->reserved_stock_before,
            'reserved_stock_after' => (float)$this->reserved_stock_after,
            'reference_number' => $this->reference_number,
            'notes' => $this->notes,
            'created_by_name' => $this->creator?->name,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}

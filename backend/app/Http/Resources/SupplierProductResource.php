<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SupplierProductResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'supplier_id' => $this->supplier_id,
            'supplier_name' => $this->supplier?->name,
            'product_id' => $this->product_id,
            'sku' => $this->sku,
            'name' => $this->product?->name,
            'category_id' => $this->product?->category_id,
            'category_name' => $this->product?->category?->name,
            'category_slug' => $this->product?->category?->slug,
            'image_url' => $this->image_url ?? $this->product?->image_url,
            'unit' => $this->unit,
            'stock_unit' => $this->stock_unit,
            'unit_price' => (float)$this->unit_price,
            'physical_stock' => (float)$this->physical_stock,
            'reserved_stock' => (float)$this->reserved_stock,
            'available_stock' => (float)$this->available_stock,
            'minimum_stock' => (float)$this->minimum_stock,
            'perishability' => $this->perishability,
            'stock_status' => $this->stock_status,
            'is_active' => $this->is_active,
            'description' => $this->description,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}

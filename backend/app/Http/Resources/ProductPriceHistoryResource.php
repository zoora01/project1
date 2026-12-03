<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProductPriceHistoryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $old = (float)$this->old_price;
        $new = (float)$this->new_price;
        $diff = $new - $old;
        $pct = ($old > 0) ? round(($diff / $old) * 100, 2) : 0;

        return [
            'id' => $this->id,
            'supplier_product_id' => $this->supplier_product_id,
            'old_price' => $old,
            'new_price' => $new,
            'difference' => $diff,
            'percentage_change' => $pct,
            'notes' => $this->notes,
            'changed_by' => $this->changed_by,
            'changed_by_name' => $this->changedByUser?->name ?? 'Admin Sistem',
            'created_at' => $this->created_at?->toIso8601String(),
            'created_at_formatted' => $this->created_at?->translatedFormat('d F Y, H:i') ?? $this->created_at?->format('d/m/Y H:i'),
        ];
    }
}


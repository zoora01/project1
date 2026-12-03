<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PaymentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $po = $this->purchaseOrder;
        $supplier = $po?->supplier;
        $restaurant = $po?->restaurant;

        return [
            'id' => $this->id,
            'payment_number' => $this->payment_number,
            'purchase_order_id' => $this->purchase_order_id,
            'po_number' => $po?->po_number,
            'po_status' => $po?->status,
            'restaurant_id' => $po?->restaurant_id,
            'restaurant_name' => $restaurant?->name,
            'supplier_id' => $po?->supplier_id,
            'supplier_name' => $supplier?->name,
            'supplier_bank_name' => $supplier?->bank_name,
            'supplier_bank_account_number' => $supplier?->bank_account_number,
            'supplier_bank_account_holder' => $supplier?->bank_account_holder,
            'payment_method' => $this->payment_method,
            'amount_paid' => (float)$this->amount_paid,
            'payment_date' => $this->payment_date?->format('Y-m-d'),
            'reference_number' => $this->reference_number,
            'status' => $this->status,
            'verified_by_user_id' => $this->verified_by_user_id,
            'verified_by_user_name' => $this->verifiedByUser?->name,
            'verified_at' => $this->verified_at?->toISOString(),
            'rejection_reason' => $this->rejection_reason,
            'notes' => $this->notes,
            'proofs' => PaymentProofResource::collection($this->whenLoaded('proofs')),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}

<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class GoodsReceiptItem extends Model
{
    use HasFactory;

    protected $fillable = [
        'goods_receipt_id',
        'purchase_order_item_id',
        'ordered_qty',
        'shipped_qty',
        'received_good_qty',
        'received_damaged_qty',
        'received_missing_qty',
        'damage_reason',
        'evidence_photo_url',
    ];

    protected function casts(): array
    {
        return [
            'ordered_qty' => 'decimal:2',
            'shipped_qty' => 'decimal:2',
            'received_good_qty' => 'decimal:2',
            'received_damaged_qty' => 'decimal:2',
            'received_missing_qty' => 'decimal:2',
        ];
    }

    public function goodsReceipt(): BelongsTo
    {
        return $this->belongsTo(GoodsReceipt::class);
    }

    public function purchaseOrderItem(): BelongsTo
    {
        return $this->belongsTo(PurchaseOrderItem::class);
    }
}

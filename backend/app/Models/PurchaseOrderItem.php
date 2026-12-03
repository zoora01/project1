<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PurchaseOrderItem extends Model
{
    use HasFactory;

    protected $fillable = [
        'purchase_order_id',
        'supplier_product_id',
        'item_sku_snapshot',
        'item_name_snapshot',
        'unit_price_at_order',
        'unit',
        'ordered_quantity',
        'confirmed_quantity',
        'subtotal_price',
        'item_notes',
    ];

    protected function casts(): array
    {
        return [
            'unit_price_at_order' => 'decimal:2',
            'ordered_quantity' => 'decimal:2',
            'confirmed_quantity' => 'decimal:2',
            'subtotal_price' => 'decimal:2',
        ];
    }

    public function purchaseOrder(): BelongsTo
    {
        return $this->belongsTo(PurchaseOrder::class);
    }

    public function supplierProduct(): BelongsTo
    {
        return $this->belongsTo(SupplierProduct::class);
    }

    public function shipmentItems(): HasMany
    {
        return $this->hasMany(ShipmentItem::class);
    }

    public function goodsReceiptItems(): HasMany
    {
        return $this->hasMany(GoodsReceiptItem::class);
    }
}

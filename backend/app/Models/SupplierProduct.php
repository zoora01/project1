<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class SupplierProduct extends Model
{
    use HasFactory, SoftDeletes;

    protected $fillable = [
        'supplier_id',
        'product_id',
        'sku',
        'unit_price',
        'unit',
        'stock_unit',
        'physical_stock',
        'reserved_stock',
        'minimum_stock',
        'perishability',
        'is_active',
        'description',
    ];

    protected function casts(): array
    {
        return [
            'unit_price' => 'decimal:2',
            'physical_stock' => 'decimal:2',
            'reserved_stock' => 'decimal:2',
            'available_stock' => 'decimal:2',
            'minimum_stock' => 'decimal:2',
            'is_active' => 'boolean',
        ];
    }

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function inventoryLogs(): HasMany
    {
        return $this->hasMany(InventoryLog::class);
    }

    public function priceHistories(): HasMany
    {
        return $this->hasMany(ProductPriceHistory::class)->orderBy('id', 'desc');
    }

    public function purchaseOrderItems(): HasMany
    {
        return $this->hasMany(PurchaseOrderItem::class);
    }

    public function getStockStatusAttribute(): string
    {
        if (!$this->is_active) {
            return 'INACTIVE';
        }
        if ($this->available_stock <= 0) {
            return 'OUT_OF_STOCK';
        }
        if ($this->available_stock <= $this->minimum_stock) {
            return 'LOW_STOCK';
        }
        return 'IN_STOCK';
    }
}

<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class InventoryLog extends Model
{
    use HasFactory;

    protected $fillable = [
        'supplier_product_id',
        'transaction_type',
        'quantity_change',
        'physical_stock_before',
        'physical_stock_after',
        'reserved_stock_before',
        'reserved_stock_after',
        'reference_number',
        'notes',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'quantity_change' => 'decimal:2',
            'physical_stock_before' => 'decimal:2',
            'physical_stock_after' => 'decimal:2',
            'reserved_stock_before' => 'decimal:2',
            'reserved_stock_after' => 'decimal:2',
        ];
    }

    public function supplierProduct(): BelongsTo
    {
        return $this->belongsTo(SupplierProduct::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}

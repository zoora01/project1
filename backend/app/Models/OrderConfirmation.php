<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OrderConfirmation extends Model
{
    use HasFactory;

    protected $fillable = [
        'purchase_order_id',
        'confirmed_by_user_id',
        'is_auto_confirmed',
        'confirmation_type',
        'confirmation_date',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'confirmation_date' => 'datetime',
            'is_auto_confirmed' => 'boolean',
        ];
    }

    public function purchaseOrder(): BelongsTo
    {
        return $this->belongsTo(PurchaseOrder::class);
    }

    public function confirmedByUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'confirmed_by_user_id');
    }
}

<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Restaurant extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'name',
        'business_type',
        'code',
        'address',
        'city',
        'phone_number',
        'contact_person',
        'pic_position',
        'is_active',
        'auto_confirm_po',
        'document_path',
        'document_original_name',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
            'auto_confirm_po' => 'boolean',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function purchaseOrders(): HasMany
    {
        return $this->hasMany(PurchaseOrder::class);
    }
}

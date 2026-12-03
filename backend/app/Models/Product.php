<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\Storage;

class Product extends Model
{
    use HasFactory, SoftDeletes;

    protected $fillable = [
        'category_id',
        'name',
        'default_unit',
        'perishability',
        'description',
        'image_path',
        'image_url',
        'is_active',
    ];

    /**
     * Get accessible product image public URL.
     */
    public function getImageUrlAttribute(): ?string
    {
        if (!empty($this->attributes['image_path'])) {
            return Storage::disk('public')->url($this->attributes['image_path']);
        }

        return $this->attributes['image_url'] ?? null;
    }

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
        ];
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function supplierProducts(): HasMany
    {
        return $this->hasMany(SupplierProduct::class);
    }
}

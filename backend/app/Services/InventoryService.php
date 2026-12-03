<?php

namespace App\Services;

use App\Models\ActivityLog;
use App\Models\InventoryLog;
use App\Models\ProductPriceHistory;
use App\Models\SupplierProduct;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class InventoryService
{
    /**
     * Update supplier product stock with atomic transaction, pessimistic lock, and audit logging.
     */
    public function updatePhysicalStock(
        int $supplierProductId,
        float $newPhysicalStock,
        ?float $newMinimumStock = null,
        int $userId = 1,
        ?string $notes = null
    ): SupplierProduct {
        return DB::transaction(function () use ($supplierProductId, $newPhysicalStock, $newMinimumStock, $userId, $notes) {
            /** @var SupplierProduct $product */
            $product = SupplierProduct::where('id', $supplierProductId)
                ->lockForUpdate()
                ->firstOrFail();

            $oldPhysical = (float)$product->physical_stock;
            $reserved = (float)$product->reserved_stock;

            // Check: available_stock = newPhysical - reserved cannot be negative
            if ($newPhysicalStock < $reserved) {
                throw ValidationException::withMessages([
                    'physical_stock' => [
                        "Stok fisik baru ({$newPhysicalStock} {$product->unit}) tidak boleh lebih kecil dari stok yang sudah dialokasikan/reserved ({$reserved} {$product->unit}) untuk pesanan berjalan."
                    ]
                ]);
            }

            $diff = $newPhysicalStock - $oldPhysical;

            $product->physical_stock = $newPhysicalStock;
            if ($newMinimumStock !== null) {
                $product->minimum_stock = $newMinimumStock;
            }
            $product->save();

            // Record inventory log
            InventoryLog::create([
                'supplier_product_id' => $product->id,
                'transaction_type' => 'MANUAL_ADJUSTMENT',
                'quantity_change' => $diff,
                'physical_stock_before' => $oldPhysical,
                'physical_stock_after' => $newPhysicalStock,
                'reserved_stock_before' => $reserved,
                'reserved_stock_after' => $reserved,
                'reference_number' => 'ADJ-' . date('YmdHis'),
                'notes' => $notes ?: 'Penyesuaian stok gudang manual oleh supplier.',
                'created_by' => $userId,
            ]);

            ActivityLog::create([
                'user_id' => $userId,
                'action' => 'UPDATE_STOCK',
                'subject_type' => SupplierProduct::class,
                'subject_id' => $product->id,
                'old_values' => ['physical_stock' => $oldPhysical],
                'new_values' => ['physical_stock' => $newPhysicalStock],
                'ip_address' => request()->ip(),
                'user_agent' => request()->userAgent(),
            ]);

            return $product->fresh(['product.category', 'supplier']);
        });
    }

    /**
     * Update selling price with audit trail.
     */
    public function updatePrice(int $supplierProductId, float $newPrice, int $userId = 1, ?string $notes = null): SupplierProduct
    {
        return DB::transaction(function () use ($supplierProductId, $newPrice, $userId, $notes) {
            $product = SupplierProduct::findOrFail($supplierProductId);
            $oldPrice = (float)$product->unit_price;

            $product->unit_price = $newPrice;
            $product->save();

            ProductPriceHistory::create([
                'supplier_product_id' => $product->id,
                'old_price' => $oldPrice,
                'new_price' => $newPrice,
                'notes' => $notes ?: 'Pembaruan harga jual oleh Admin',
                'changed_by' => $userId,
            ]);

            ActivityLog::create([
                'user_id' => $userId,
                'action' => 'UPDATE_PRICE',
                'subject_type' => SupplierProduct::class,
                'subject_id' => $product->id,
                'old_values' => ['unit_price' => $oldPrice],
                'new_values' => ['unit_price' => $newPrice, 'notes' => $notes],
                'ip_address' => request()->ip(),
                'user_agent' => request()->userAgent(),
            ]);

            return $product->fresh(['product.category', 'supplier']);
        });
    }

    /**
     * Get inventory summary metrics for supplier dashboard.
     */
    public function getInventoryMetrics(int $supplierId): array
    {
        $products = SupplierProduct::where('supplier_id', $supplierId)->get();

        $totalItems = $products->count();
        $inStock = $products->filter(fn($p) => $p->available_stock > $p->minimum_stock)->count();
        $lowStock = $products->filter(fn($p) => $p->available_stock <= $p->minimum_stock && $p->available_stock > 0)->count();
        $outOfStock = $products->filter(fn($p) => $p->available_stock <= 0)->count();
        $totalValuation = $products->sum(fn($p) => $p->physical_stock * $p->unit_price);

        return [
            'total_items' => $totalItems,
            'in_stock_items' => $inStock,
            'low_stock_items' => $lowStock,
            'out_of_stock_items' => $outOfStock,
            'total_valuation' => $totalValuation,
        ];
    }

    /**
     * Deduct stock upon shipment dispatch (reduces both physical and reserved stock).
     */
    public function deductShippedStock(
        int $supplierProductId,
        float $shippedQty,
        string $referenceNumber,
        int $userId,
        ?string $notes = null
    ): SupplierProduct {
        return DB::transaction(function () use ($supplierProductId, $shippedQty, $referenceNumber, $userId, $notes) {
            /** @var SupplierProduct $product */
            $product = SupplierProduct::where('id', $supplierProductId)
                ->lockForUpdate()
                ->firstOrFail();

            $oldPhysical = (float)$product->physical_stock;
            $oldReserved = (float)$product->reserved_stock;

            $newPhysical = max(0, $oldPhysical - $shippedQty);
            $newReserved = max(0, $oldReserved - $shippedQty);

            $product->physical_stock = $newPhysical;
            $product->reserved_stock = $newReserved;
            $product->save();

            InventoryLog::create([
                'supplier_product_id' => $product->id,
                'transaction_type' => 'SHIPMENT_OUT',
                'quantity_change' => -$shippedQty,
                'physical_stock_before' => $oldPhysical,
                'physical_stock_after' => $newPhysical,
                'reserved_stock_before' => $oldReserved,
                'reserved_stock_after' => $newReserved,
                'reference_number' => $referenceNumber,
                'notes' => $notes ?: "Pengeluaran komoditas karena pengiriman barang {$referenceNumber}",
                'created_by' => $userId,
            ]);

            return $product;
        });
    }
}

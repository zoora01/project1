<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreSupplierProductRequest;
use App\Http\Requests\UpdatePriceRequest;
use App\Http\Requests\UpdateStockRequest;
use App\Http\Requests\UpdateSupplierProductRequest;
use App\Http\Resources\InventoryLogResource;
use App\Http\Resources\ProductPriceHistoryResource;
use App\Http\Resources\SupplierProductResource;
use App\Models\ActivityLog;
use App\Models\Category;
use App\Models\InventoryLog;
use App\Models\Product;
use App\Models\ProductPriceHistory;
use App\Models\Supplier;
use App\Models\SupplierProduct;
use App\Services\InventoryService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SupplierProductController extends Controller
{
    public function __construct(
        protected InventoryService $inventoryService
    ) {}

    /**
     * Check if user is authorized to manage the given supplier product.
     * Admin has full access to all supplier products.
     */
    protected function checkOwnership($user, SupplierProduct $product): ?JsonResponse
    {
        return null;
    }

    /**
     * Get paginated supplier products with search and filtering.
     */
    public function index(Request $request): JsonResponse
    {
        $query = SupplierProduct::with(['product.category', 'supplier']);

        if ($request->filled('supplier_id')) {
            $query->where('supplier_id', (int)$request->input('supplier_id'));
        }

        // Search by product name or SKU
        if ($request->filled('q')) {
            $q = $request->input('q');
            $query->where(function ($sub) use ($q) {
                $sub->where('sku', 'LIKE', "%{$q}%")
                    ->orWhereHas('product', fn($p) => $p->where('name', 'LIKE', "%{$q}%"));
            });
        }

        // Filter by category
        if ($request->filled('category_id')) {
            $query->whereHas('product', fn($p) => $p->where('category_id', $request->input('category_id')));
        }

        // Filter by active status
        if ($request->filled('is_active')) {
            $isActive = filter_var($request->input('is_active'), FILTER_VALIDATE_BOOLEAN);
            $query->where('is_active', $isActive);
        }

        // Filter by stock status
        if ($request->filled('stock_status')) {
            $status = strtoupper($request->input('stock_status'));
            if ($status === 'OUT_OF_STOCK') {
                $query->where('available_stock', '<=', 0);
            } elseif ($status === 'LOW_STOCK') {
                $query->where('available_stock', '>', 0)
                      ->whereColumn('available_stock', '<=', 'minimum_stock');
            } elseif ($status === 'IN_STOCK') {
                $query->whereColumn('available_stock', '>', 'minimum_stock');
            }
        }

        $perPage = (int)$request->input('per_page', 15);
        $products = $query->orderBy('id', 'asc')->paginate($perPage);

        return response()->json([
            'success' => true,
            'message' => 'Daftar produk supplier berhasil diambil.',
            'data' => SupplierProductResource::collection($products),
            'meta' => [
                'current_page' => $products->currentPage(),
                'last_page' => $products->lastPage(),
                'per_page' => $products->perPage(),
                'total' => $products->total(),
            ],
        ]);
    }

    /**
     * Add new product to supplier catalog.
     */
    public function store(StoreSupplierProductRequest $request): JsonResponse
    {
        $user = $request->user();
        $supplierId = $request->filled('supplier_id')
            ? (int)$request->input('supplier_id')
            : (Supplier::first()?->id ?? 1);

        $productId = (int)$request->input('product_id');
        $sku = trim($request->input('sku'));

        if (!$productId && $request->filled('name')) {
            $catId = (int)$request->input('category_id');
            $newProduct = Product::create([
                'name' => trim($request->input('name')),
                'category_id' => $catId,
                'default_unit' => $request->input('unit'),
                'perishability' => $request->input('perishability', 'medium'),
                'description' => $request->input('description'),
                'is_active' => $request->boolean('is_active', true),
            ]);
            $productId = $newProduct->id;
        }

        // Check duplicate product in supplier catalog
        $existsProduct = SupplierProduct::where('supplier_id', $supplierId)
            ->where('product_id', $productId)
            ->exists();

        if ($existsProduct) {
            return response()->json([
                'success' => false,
                'message' => 'Produk ini sudah ada dalam katalog pasokan Anda.',
            ], 422);
        }

        // Check duplicate SKU in supplier catalog
        $existsSku = SupplierProduct::where('supplier_id', $supplierId)
            ->where('sku', $sku)
            ->exists();

        if ($existsSku) {
            return response()->json([
                'success' => false,
                'message' => 'Kode SKU ini sudah digunakan untuk produk lain di katalog Anda.',
            ], 422);
        }

        $physicalStock = (float)$request->input('physical_stock', 0);

        $product = SupplierProduct::create([
            'supplier_id' => $supplierId,
            'product_id' => $productId,
            'sku' => $sku,
            'unit_price' => (float)$request->input('unit_price'),
            'unit' => $request->input('unit'),
            'stock_unit' => $request->input('stock_unit') ?: $request->input('unit'),
            'physical_stock' => $physicalStock,
            'reserved_stock' => 0,
            'minimum_stock' => (float)$request->input('minimum_stock', 5.0),
            'perishability' => $request->input('perishability', 'medium'),
            'description' => $request->input('description'),
            'is_active' => $request->boolean('is_active', true),
        ]);

        if ($physicalStock > 0) {
            InventoryLog::create([
                'supplier_product_id' => $product->id,
                'transaction_type' => 'RESTOCK',
                'quantity_change' => $physicalStock,
                'physical_stock_before' => 0,
                'physical_stock_after' => $physicalStock,
                'reserved_stock_before' => 0,
                'reserved_stock_after' => 0,
                'reference_number' => 'INIT-' . date('YmdHis'),
                'notes' => 'Stok awal penambahan produk ke katalog pasokan.',
                'created_by' => $user->id,
            ]);
        }

        ProductPriceHistory::create([
            'supplier_product_id' => $product->id,
            'old_price' => 0.00,
            'new_price' => (float)$request->input('unit_price'),
            'notes' => 'Harga awal produk baru',
            'changed_by' => $user->id,
        ]);

        ActivityLog::create([
            'user_id' => $user->id,
            'action' => 'CREATE_SUPPLIER_PRODUCT',
            'subject_type' => SupplierProduct::class,
            'subject_id' => $product->id,
            'old_values' => null,
            'new_values' => $product->toArray(),
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Produk berhasil ditambahkan ke katalog pasokan Anda.',
            'data' => new SupplierProductResource($product->load(['product.category', 'supplier'])),
        ], 201);
    }

    /**
     * Show single product detail.
     */
    public function show(int $id, Request $request): JsonResponse
    {
        $product = SupplierProduct::with(['product.category', 'supplier'])->findOrFail($id);

        if ($error = $this->checkOwnership($request->user(), $product)) {
            return $error;
        }

        return response()->json([
            'success' => true,
            'message' => 'Detail produk berhasil diambil.',
            'data' => new SupplierProductResource($product),
        ]);
    }

    /**
     * Update supplier product details (unit, status, minimum stock, description).
     */
    public function update(int $id, UpdateSupplierProductRequest $request): JsonResponse
    {
        $product = SupplierProduct::findOrFail($id);

        if ($error = $this->checkOwnership($request->user(), $product)) {
            return $error;
        }

        $old = $product->toArray();
        $validated = $request->validated();

        // Update linked master product attributes if supplied
        if ($product->product && ($request->filled('name') || $request->filled('category_id'))) {
            $prodUpdates = [];
            if ($request->filled('name')) {
                $prodUpdates['name'] = trim($request->input('name'));
            }
            if ($request->filled('category_id')) {
                $prodUpdates['category_id'] = (int)$request->input('category_id');
            }
            if ($request->filled('unit')) {
                $prodUpdates['default_unit'] = $request->input('unit');
            }
            $product->product->update($prodUpdates);
        }

        $product->update($validated);

        ActivityLog::create([
            'user_id' => $request->user()->id,
            'action' => 'UPDATE_SUPPLIER_PRODUCT_METADATA',
            'subject_type' => SupplierProduct::class,
            'subject_id' => $product->id,
            'old_values' => $old,
            'new_values' => $product->fresh()->toArray(),
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Informasi produk berhasil diperbarui.',
            'data' => new SupplierProductResource($product->fresh(['product.category', 'supplier'])),
        ]);
    }

    /**
     * Update physical stock.
     */
    public function updateStock(int $id, UpdateStockRequest $request): JsonResponse
    {
        $product = SupplierProduct::findOrFail($id);

        if ($error = $this->checkOwnership($request->user(), $product)) {
            return $error;
        }

        $updated = $this->inventoryService->updatePhysicalStock(
            $id,
            (float)$request->validated('physical_stock'),
            $request->filled('minimum_stock') ? (float)$request->validated('minimum_stock') : null,
            $request->user()->id,
            $request->validated('notes')
        );

        return response()->json([
            'success' => true,
            'message' => 'Stok produk berhasil diperbarui.',
            'data' => new SupplierProductResource($updated),
        ]);
    }

    /**
     * Update unit price.
     */
    public function updatePrice(int $id, UpdatePriceRequest $request): JsonResponse
    {
        $product = SupplierProduct::findOrFail($id);

        if ($error = $this->checkOwnership($request->user(), $product)) {
            return $error;
        }

        $updated = $this->inventoryService->updatePrice(
            $id,
            (float)$request->validated('unit_price'),
            $request->user()->id,
            $request->validated('notes')
        );

        return response()->json([
            'success' => true,
            'message' => 'Harga produk berhasil diperbarui.',
            'data' => new SupplierProductResource($updated),
        ]);
    }

    /**
     * Get inventory logs for a supplier product.
     */
    public function inventoryLogs(int $id, Request $request): JsonResponse
    {
        $product = SupplierProduct::findOrFail($id);

        if ($error = $this->checkOwnership($request->user(), $product)) {
            return $error;
        }

        $logs = InventoryLog::with(['creator', 'supplierProduct.product'])
            ->where('supplier_product_id', $id)
            ->orderBy('id', 'desc')
            ->limit(30)
            ->get();

        return response()->json([
            'success' => true,
            'message' => 'Riwayat mutasi stok berhasil diambil.',
            'data' => InventoryLogResource::collection($logs),
        ]);
    }

    /**
     * Get price change history for a product.
     */
    public function priceHistory(int $id, Request $request): JsonResponse
    {
        $product = SupplierProduct::findOrFail($id);

        $histories = ProductPriceHistory::with(['changedByUser'])
            ->where('supplier_product_id', $id)
            ->orderBy('id', 'desc')
            ->get();

        return response()->json([
            'success' => true,
            'message' => 'Riwayat perubahan harga berhasil diambil.',
            'data' => ProductPriceHistoryResource::collection($histories),
        ]);
    }

    /**
     * Toggle product active/inactive status.
     */
    public function toggleStatus(int $id, Request $request): JsonResponse
    {
        $product = SupplierProduct::findOrFail($id);
        $product->is_active = !$product->is_active;
        $product->save();

        ActivityLog::create([
            'user_id' => $request->user()->id,
            'action' => 'TOGGLE_PRODUCT_STATUS',
            'subject_type' => SupplierProduct::class,
            'subject_id' => $product->id,
            'old_values' => ['is_active' => !$product->is_active],
            'new_values' => ['is_active' => $product->is_active],
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        $statusStr = $product->is_active ? 'diaktifkan' : 'dinonaktifkan';

        return response()->json([
            'success' => true,
            'message' => "Status produk berhasil {$statusStr}.",
            'data' => new SupplierProductResource($product->fresh(['product.category', 'supplier'])),
        ]);
    }

    /**
     * Soft delete product.
     */
    public function destroy(int $id, Request $request): JsonResponse
    {
        $product = SupplierProduct::findOrFail($id);
        $name = $product->product?->name ?? $product->sku;

        $product->delete(); // Soft delete

        ActivityLog::create([
            'user_id' => $request->user()->id,
            'action' => 'SOFT_DELETE_PRODUCT',
            'subject_type' => SupplierProduct::class,
            'subject_id' => $id,
            'old_values' => ['name' => $name, 'sku' => $product->sku],
            'new_values' => ['deleted_at' => now()],
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json([
            'success' => true,
            'message' => "Produk \"{$name}\" berhasil dinonaktifkan / diarsipkan ke soft delete.",
        ]);
    }
}

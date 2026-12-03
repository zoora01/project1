<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\CategoryResource;
use App\Http\Resources\SupplierProductResource;
use App\Models\Category;
use App\Models\PurchaseOrderItem;
use App\Models\SupplierProduct;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class CatalogController extends Controller
{
    /**
     * B2B Catalog for Restaurant procurement.
     */
    public function index(Request $request): JsonResponse
    {
        $query = SupplierProduct::with(['product.category', 'supplier'])
            ->where('is_active', true);

        // Search product name or SKU
        if ($request->filled('q')) {
            $q = $request->input('q');
            $query->where(function ($sub) use ($q) {
                $sub->where('sku', 'LIKE', "%{$q}%")
                    ->orWhereHas('product', fn($p) => $p->where('name', 'LIKE', "%{$q}%"));
            });
        }

        // Filter by category slug or id
        if ($request->filled('category')) {
            $category = $request->input('category');
            $query->whereHas('product.category', function ($c) use ($category) {
                $c->where('slug', $category)->orWhere('id', $category);
            });
        }

        // Filter by supplier if multiple
        if ($request->filled('supplier_id')) {
            $query->where('supplier_id', $request->input('supplier_id'));
        }

        // Filter by stock status if requested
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

        $perPage = (int)$request->input('per_page', 24);
        $products = $query->orderBy('available_stock', 'desc')
            ->orderBy('id', 'asc')
            ->paginate($perPage);

        return response()->json([
            'success' => true,
            'message' => 'Katalog produk berhasil diambil.',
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
     * Show single catalog product detail.
     */
    public function show(int $id): JsonResponse
    {
        $product = SupplierProduct::with(['product.category', 'supplier'])
            ->where('is_active', true)
            ->findOrFail($id);

        return response()->json([
            'success' => true,
            'message' => 'Detail produk katalog berhasil diambil.',
            'data' => new SupplierProductResource($product),
        ]);
    }

    /**
     * List active categories with product counts.
     */
    public function categories(): JsonResponse
    {
        $categories = Category::withCount('products')
            ->where('is_active', true)
            ->orderBy('id', 'asc')
            ->get();

        return response()->json([
            'success' => true,
            'message' => 'Kategori berhasil diambil.',
            'data' => CategoryResource::collection($categories),
        ]);
    }

    /**
     * Get frequently ordered products for the logged-in restaurant.
     */
    public function frequentlyOrdered(Request $request): JsonResponse
    {
        $user = $request->user();
        $restaurantId = $user->restaurant?->id;

        if (!$restaurantId) {
            return response()->json([
                'success' => true,
                'message' => 'Belum ada riwayat pesanan.',
                'data' => [],
            ]);
        }

        $topIds = PurchaseOrderItem::query()
            ->select('purchase_order_items.supplier_product_id', DB::raw('COUNT(*) as order_freq'))
            ->join('purchase_orders', 'purchase_orders.id', '=', 'purchase_order_items.purchase_order_id')
            ->where('purchase_orders.restaurant_id', $restaurantId)
            ->whereNotIn('purchase_orders.status', ['CANCELLED', 'REJECTED'])
            ->groupBy('purchase_order_items.supplier_product_id')
            ->orderByDesc('order_freq')
            ->limit(8)
            ->pluck('purchase_order_items.supplier_product_id')
            ->toArray();

        if (empty($topIds)) {
            return response()->json([
                'success' => true,
                'message' => 'Belum ada komoditas yang sering dipesan.',
                'data' => [],
            ]);
        }

        $products = SupplierProduct::with(['product.category', 'supplier'])
            ->whereIn('id', $topIds)
            ->where('is_active', true)
            ->get()
            ->sortBy(fn($sp) => array_search($sp->id, $topIds))
            ->values();

        return response()->json([
            'success' => true,
            'message' => 'Komoditas yang sering dipesan berhasil diambil.',
            'data' => SupplierProductResource::collection($products),
        ]);
    }
}

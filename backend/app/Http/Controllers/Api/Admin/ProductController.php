<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreProductRequest;
use App\Http\Requests\UpdateProductRequest;
use App\Http\Resources\ProductResource;
use App\Models\ActivityLog;
use App\Models\Product;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class ProductController extends Controller
{
    /**
     * List all master products with pagination, search, and category filtering.
     */
    public function index(Request $request): JsonResponse
    {
        $query = Product::with(['category'])->withCount('supplierProducts');

        if ($request->filled('q')) {
            $q = $request->input('q');
            $query->where(function ($sub) use ($q) {
                $sub->where('name', 'LIKE', "%{$q}%")
                    ->orWhere('description', 'LIKE', "%{$q}%");
            });
        }

        if ($request->filled('category_id')) {
            $query->where('category_id', $request->input('category_id'));
        }

        if ($request->filled('is_active')) {
            $isActive = filter_var($request->input('is_active'), FILTER_VALIDATE_BOOLEAN);
            $query->where('is_active', $isActive);
        }

        $perPage = (int)$request->input('per_page', 20);
        $products = $query->orderBy('id', 'asc')->paginate($perPage);

        return response()->json([
            'success' => true,
            'message' => 'Daftar master produk berhasil diambil.',
            'data' => ProductResource::collection($products),
            'meta' => [
                'current_page' => $products->currentPage(),
                'last_page' => $products->lastPage(),
                'per_page' => $products->perPage(),
                'total' => $products->total(),
            ],
        ]);
    }

    /**
     * Show single master product.
     */
    public function show(int $id): JsonResponse
    {
        $product = Product::with(['category', 'supplierProducts.supplier'])->withCount('supplierProducts')->findOrFail($id);

        return response()->json([
            'success' => true,
            'message' => 'Detail master produk berhasil diambil.',
            'data' => new ProductResource($product),
        ]);
    }

    /**
     * Create new master product.
     */
    public function store(StoreProductRequest $request): JsonResponse
    {
        $data = $request->validated();
        $data['is_active'] = $request->has('is_active') ? $request->boolean('is_active') : true;

        if ($request->hasFile('image')) {
            $path = $request->file('image')->store('products', 'public');
            $data['image_path'] = $path;
            $data['image_url'] = Storage::disk('public')->url($path);
        }

        $product = Product::create($data);

        ActivityLog::create([
            'user_id' => $request->user()->id,
            'action' => 'CREATE_MASTER_PRODUCT',
            'subject_type' => Product::class,
            'subject_id' => $product->id,
            'old_values' => null,
            'new_values' => $product->toArray(),
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Master produk berhasil ditambahkan.',
            'data' => new ProductResource($product->load('category')),
        ], 201);
    }

    /**
     * Update master product.
     */
    public function update(int $id, UpdateProductRequest $request): JsonResponse
    {
        $product = Product::findOrFail($id);
        $old = $product->toArray();
        $data = $request->validated();

        if ($request->has('is_active')) {
            $data['is_active'] = $request->boolean('is_active');
        }

        // Handle safe image removal request
        if ($request->boolean('remove_image')) {
            if ($product->image_path && Storage::disk('public')->exists($product->image_path)) {
                Storage::disk('public')->delete($product->image_path);
            }
            $data['image_path'] = null;
            $data['image_url'] = null;
        }

        // Handle new image upload: save new image first, then delete old image
        if ($request->hasFile('image')) {
            $newPath = $request->file('image')->store('products', 'public');
            $oldPath = $product->image_path;
            if ($oldPath && Storage::disk('public')->exists($oldPath)) {
                Storage::disk('public')->delete($oldPath);
            }
            $data['image_path'] = $newPath;
            $data['image_url'] = Storage::disk('public')->url($newPath);
        }

        $product->update($data);

        ActivityLog::create([
            'user_id' => $request->user()->id,
            'action' => 'UPDATE_MASTER_PRODUCT',
            'subject_type' => Product::class,
            'subject_id' => $product->id,
            'old_values' => $old,
            'new_values' => $product->fresh()->toArray(),
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Master produk berhasil diperbarui.',
            'data' => new ProductResource($product->fresh(['category'])),
        ]);
    }

    /**
     * Dedicated endpoint to safely upload or replace product image.
     */
    public function uploadImage(int $id, Request $request): JsonResponse
    {
        $request->validate([
            'image' => ['required', 'file', 'image', 'mimes:jpeg,jpg,png,webp', 'max:2048'],
        ], [
            'image.required' => 'File gambar wajib disertakan.',
            'image.file' => 'File gambar tidak valid.',
            'image.image' => 'File yang diunggah harus berupa gambar.',
            'image.mimes' => 'Format gambar harus berupa JPG, JPEG, PNG, atau WebP.',
            'image.max' => 'Ukuran file gambar maksimal 2 MB (2048 KB).',
        ]);

        $product = Product::findOrFail($id);
        $old = $product->toArray();

        // Save new image first
        $newPath = $request->file('image')->store('products', 'public');
        $oldPath = $product->image_path;
        if ($oldPath && Storage::disk('public')->exists($oldPath)) {
            Storage::disk('public')->delete($oldPath);
        }

        $product->update([
            'image_path' => $newPath,
            'image_url' => Storage::disk('public')->url($newPath),
        ]);

        ActivityLog::create([
            'user_id' => $request->user()->id,
            'action' => 'UPLOAD_PRODUCT_IMAGE',
            'subject_type' => Product::class,
            'subject_id' => $product->id,
            'old_values' => ['image_path' => $old['image_path'], 'image_url' => $old['image_url']],
            'new_values' => ['image_path' => $newPath, 'image_url' => Storage::disk('public')->url($newPath)],
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Gambar master produk berhasil diunggah.',
            'data' => new ProductResource($product->fresh(['category'])),
        ]);
    }

    /**
     * Dedicated endpoint to safely remove product image.
     */
    public function deleteImage(int $id, Request $request): JsonResponse
    {
        $product = Product::findOrFail($id);
        $old = $product->toArray();

        if ($product->image_path && Storage::disk('public')->exists($product->image_path)) {
            Storage::disk('public')->delete($product->image_path);
        }

        $product->update([
            'image_path' => null,
            'image_url' => null,
        ]);

        ActivityLog::create([
            'user_id' => $request->user()->id,
            'action' => 'DELETE_PRODUCT_IMAGE',
            'subject_type' => Product::class,
            'subject_id' => $product->id,
            'old_values' => ['image_path' => $old['image_path'], 'image_url' => $old['image_url']],
            'new_values' => ['image_path' => null, 'image_url' => null],
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Gambar master produk berhasil dihapus.',
            'data' => new ProductResource($product->fresh(['category'])),
        ]);
    }

    /**
     * Delete master product or prompt deactivation if relations exist.
     */
    public function destroy(int $id, Request $request): JsonResponse
    {
        $product = Product::withCount('supplierProducts')->findOrFail($id);

        if ($product->supplier_products_count > 0) {
            return response()->json([
                'success' => false,
                'message' => 'Produk tidak dapat dihapus karena sudah memiliki ' . $product->supplier_products_count . ' pasokan supplier aktif. Anda dapat menonaktifkan status produk ini.',
            ], 422);
        }

        $old = $product->toArray();
        $product->delete();

        ActivityLog::create([
            'user_id' => $request->user()->id,
            'action' => 'DELETE_MASTER_PRODUCT',
            'subject_type' => Product::class,
            'subject_id' => $id,
            'old_values' => $old,
            'new_values' => null,
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Master produk berhasil dihapus.',
        ]);
    }
}

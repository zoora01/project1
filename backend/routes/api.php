<?php

use App\Http\Controllers\Api\Admin\CategoryController as AdminCategoryController;
use App\Http\Controllers\Api\Admin\ProductController as AdminProductController;
use App\Http\Controllers\Api\AdminRegistrationController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CatalogController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\GoodsReceiptController;
use App\Http\Controllers\Api\ActivityLogController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\PaymentController;
use App\Http\Controllers\Api\PurchaseOrderController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\SettingsController;
use App\Http\Controllers\Api\ShipmentController;
use App\Http\Controllers\Api\SupplierProductController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| SupplyFlow API Routes
|--------------------------------------------------------------------------
*/

// Public Company Info
Route::get('/company-info', [SettingsController::class, 'publicCompanyInfo']);

// Public Authentication & Registration
Route::prefix('auth')->group(function () {
    Route::post('/login', [AuthController::class, 'login']);
    Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:10,1');
    Route::post('/resubmit-registration', [AuthController::class, 'resubmitRegistration'])->middleware('throttle:10,1');
    Route::post('/forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:10,1');
    Route::post('/reset-password', [AuthController::class, 'resetPassword'])->middleware('throttle:10,1');
});

// Protected Routes (Sanctum)
Route::middleware('auth:sanctum')->group(function () {
    // Current user & session
    Route::prefix('auth')->group(function () {
        Route::post('/logout', [AuthController::class, 'logout']);
        Route::get('/me', [AuthController::class, 'me']);
    });

    // Settings (Profile, Security, Restaurant Data, Company Data)
    Route::prefix('settings')->group(function () {
        Route::get('/', [SettingsController::class, 'show']);
        Route::put('/profile', [SettingsController::class, 'updateProfile']);
        Route::put('/password', [SettingsController::class, 'updatePassword']);
        Route::put('/restaurant', [SettingsController::class, 'updateRestaurant'])->middleware('role:RESTAURANT');
        Route::put('/company', [SettingsController::class, 'updateCompany'])->middleware('role:ADMIN');
    });

    // Dashboard Statistics (Role-aware)
    Route::get('/dashboard/stats', [DashboardController::class, 'stats']);

    // B2B Catalog Exploration (Restaurant procurement & general reference)
    Route::prefix('catalog')->group(function () {
        Route::get('/', [CatalogController::class, 'index']);
        Route::get('/categories', [CatalogController::class, 'categories']);
        Route::get('/frequently-ordered', [CatalogController::class, 'frequentlyOrdered']);
        Route::get('/{id}', [CatalogController::class, 'show']);
    });

    // Reference master products list for supply addition
    Route::get('/master-products', [AdminProductController::class, 'index']);

    // Reference restaurants list for admin filters
    Route::get('/restaurants', function () {
        return response()->json([
            'success' => true,
            'data' => \App\Models\Restaurant::where('is_active', true)->select('id', 'name', 'code')->orderBy('name')->get(),
        ]);
    });

    // Purchase Orders (Role-filtered)
    Route::prefix('purchase-orders')->group(function () {
        Route::get('/', [PurchaseOrderController::class, 'index']);
        Route::post('/', [PurchaseOrderController::class, 'store']);
        Route::post('/bulk-confirm', [PurchaseOrderController::class, 'bulkConfirm']);
        Route::get('/{id}', [PurchaseOrderController::class, 'show']);
        Route::get('/{id}/reorder', [PurchaseOrderController::class, 'reorder']);
        Route::get('/{id}/pdf', [PurchaseOrderController::class, 'exportPdf']);
        Route::get('/{id}/excel', [PurchaseOrderController::class, 'exportExcel']);
        Route::post('/{id}/submit', [PurchaseOrderController::class, 'submitDraft']);
        Route::post('/{id}/cancel', [PurchaseOrderController::class, 'cancel']);
        Route::post('/{id}/confirm', [PurchaseOrderController::class, 'confirm']);
        Route::post('/{id}/quick-confirm', [PurchaseOrderController::class, 'quickConfirm']);
        Route::post('/{id}/ship', [PurchaseOrderController::class, 'ship']);
        Route::post('/{id}/reject', [PurchaseOrderController::class, 'reject']);
    });

    // Shipments (Role-filtered, Supplier creates/manages, Restaurant reads)
    Route::prefix('shipments')->group(function () {
        Route::get('/', [ShipmentController::class, 'index']);
        Route::get('/ready-orders', [ShipmentController::class, 'readyOrders']);
        Route::post('/', [ShipmentController::class, 'store']);
        Route::get('/{id}', [ShipmentController::class, 'show']);
        Route::post('/{id}/dispatch', [ShipmentController::class, 'dispatch']);
        Route::post('/{id}/arrive', [ShipmentController::class, 'arrive']);
    });

    // Goods Receipts (Role-filtered, Restaurant creates/manages, Supplier & Admin read)
    Route::prefix('goods-receipts')->group(function () {
        Route::get('/', [GoodsReceiptController::class, 'index']);
        Route::get('/pending-shipments', [GoodsReceiptController::class, 'pendingShipments']);
        Route::post('/', [GoodsReceiptController::class, 'store']);
        Route::get('/{id}', [GoodsReceiptController::class, 'show']);
    });

    // Payments (Role-filtered: Restaurant creates, Supplier verifies/rejects, all see their own)
    Route::prefix('payments')->group(function () {
        Route::get('/', [PaymentController::class, 'index']);
        Route::get('/unpaid-orders', [PaymentController::class, 'unpaidOrders']);
        Route::post('/', [PaymentController::class, 'store']);
        Route::get('/{id}', [PaymentController::class, 'show']);
        Route::get('/{id}/proof', [PaymentController::class, 'downloadProof']);
        Route::post('/{id}/verify', [PaymentController::class, 'verify']);
        Route::post('/{id}/reject', [PaymentController::class, 'reject']);
    });

    // In-app Notifications (User-isolated)
    Route::prefix('notifications')->group(function () {
        Route::get('/', [NotificationController::class, 'index']);
        Route::get('/unread-count', [NotificationController::class, 'unreadCount']);
        Route::put('/read-all', [NotificationController::class, 'markAllAsRead']);
        Route::put('/{id}/read', [NotificationController::class, 'markAsRead']);
        Route::delete('/{id}', [NotificationController::class, 'destroy']);
    });

    // Audit Activity Logs (Admin views all, other roles view own)
    Route::prefix('activity-logs')->group(function () {
        Route::get('/', [ActivityLogController::class, 'index']);
        Route::get('/{id}', [ActivityLogController::class, 'show']);
    });

    // Executive & Operational Reports (Role-filtered)
    Route::prefix('reports')->group(function () {
        Route::get('/summary', [ReportController::class, 'summary']);
        Route::get('/analytics', [ReportController::class, 'analytics']);
        Route::get('/orders', [ReportController::class, 'orders']);
        Route::get('/orders/excel', [ReportController::class, 'exportOrdersExcel']);
        Route::get('/payments', [ReportController::class, 'payments']);
        Route::get('/payments/excel', [ReportController::class, 'exportPaymentsExcel']);
        Route::get('/partners', [ReportController::class, 'partners']);
    });

    // Admin Master Catalog Products & Inventory Management (Admin only)
    Route::middleware('role:ADMIN')->prefix('admin')->group(function () {
        Route::get('/catalog-products', [SupplierProductController::class, 'index']);
        Route::post('/catalog-products', [SupplierProductController::class, 'store']);
        Route::get('/catalog-products/{id}', [SupplierProductController::class, 'show']);
        Route::put('/catalog-products/{id}', [SupplierProductController::class, 'update']);
        Route::delete('/catalog-products/{id}', [SupplierProductController::class, 'destroy']);
        Route::patch('/catalog-products/{id}/toggle-status', [SupplierProductController::class, 'toggleStatus']);
        Route::put('/catalog-products/{id}/stock', [SupplierProductController::class, 'updateStock']);
        Route::put('/catalog-products/{id}/price', [SupplierProductController::class, 'updatePrice']);
        Route::get('/catalog-products/{id}/logs', [SupplierProductController::class, 'inventoryLogs']);
        Route::get('/catalog-products/{id}/price-history', [SupplierProductController::class, 'priceHistory']);

        // Master commodities & categories
        Route::get('/products', [AdminProductController::class, 'index']);
        Route::post('/products', [AdminProductController::class, 'store']);
        Route::get('/products/{id}', [AdminProductController::class, 'show']);
        Route::put('/products/{id}', [AdminProductController::class, 'update']);
        Route::post('/products/{id}', [AdminProductController::class, 'update']); // Allows multipart/form-data update
        Route::delete('/products/{id}', [AdminProductController::class, 'destroy']);
        Route::post('/products/{id}/image', [AdminProductController::class, 'uploadImage']);
        Route::delete('/products/{id}/image', [AdminProductController::class, 'deleteImage']);

        Route::get('/categories', [AdminCategoryController::class, 'index']);
        Route::post('/categories', [AdminCategoryController::class, 'store']);
        Route::get('/categories/{id}', [AdminCategoryController::class, 'show']);
        Route::put('/categories/{id}', [AdminCategoryController::class, 'update']);
        Route::delete('/categories/{id}', [AdminCategoryController::class, 'destroy']);

        // Restaurant auto-confirm settings (Admin only)
        Route::get('/restaurants', function () {
            return response()->json([
                'success' => true,
                'data' => \App\Models\Restaurant::where('is_active', true)
                    ->select('id', 'name', 'code', 'city', 'auto_confirm_po')
                    ->orderBy('name')
                    ->get(),
            ]);
        });
        Route::patch('/restaurants/{id}/auto-confirm', function (int $id, \Illuminate\Http\Request $request) {
            $validated = $request->validate([
                'auto_confirm_po' => 'required|boolean',
            ]);
            $restaurant = \App\Models\Restaurant::findOrFail($id);
            $restaurant->auto_confirm_po = (bool)$validated['auto_confirm_po'];
            $restaurant->save();

            return response()->json([
                'success' => true,
                'message' => "Konfirmasi otomatis untuk {$restaurant->name} " . ($restaurant->auto_confirm_po ? 'diaktifkan' : 'dinonaktifkan') . '.',
                'data' => [
                    'id' => $restaurant->id,
                    'name' => $restaurant->name,
                    'auto_confirm_po' => (bool)$restaurant->auto_confirm_po,
                ],
            ]);
        });

        // Restaurant Registrations & Account Management (Admin only)
        Route::get('/registrations', [AdminRegistrationController::class, 'index']);
        Route::get('/registrations/{id}', [AdminRegistrationController::class, 'show']);
        Route::post('/registrations/{id}/approve', [AdminRegistrationController::class, 'approve']);
        Route::post('/registrations/{id}/reject', [AdminRegistrationController::class, 'reject']);
        Route::post('/registrations/{id}/suspend', [AdminRegistrationController::class, 'suspend']);
        Route::post('/registrations/{id}/reset-password', [AdminRegistrationController::class, 'resetPassword']);
        Route::get('/registrations/{id}/document', [AdminRegistrationController::class, 'downloadDocument']);
    });

    // Backward-compatible alias for existing frontend calls (Admin only)
    Route::middleware('role:ADMIN')->prefix('supplier')->group(function () {
        Route::get('/products', [SupplierProductController::class, 'index']);
        Route::post('/products', [SupplierProductController::class, 'store']);
        Route::get('/products/{id}', [SupplierProductController::class, 'show']);
        Route::put('/products/{id}', [SupplierProductController::class, 'update']);
        Route::delete('/products/{id}', [SupplierProductController::class, 'destroy']);
        Route::patch('/products/{id}/toggle-status', [SupplierProductController::class, 'toggleStatus']);
        Route::put('/products/{id}/stock', [SupplierProductController::class, 'updateStock']);
        Route::put('/products/{id}/price', [SupplierProductController::class, 'updatePrice']);
        Route::get('/products/{id}/logs', [SupplierProductController::class, 'inventoryLogs']);
        Route::get('/products/{id}/price-history', [SupplierProductController::class, 'priceHistory']);
    });
});


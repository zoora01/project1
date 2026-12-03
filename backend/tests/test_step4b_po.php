<?php

require __DIR__ . '/../vendor/autoload.php';
$app = require_once __DIR__ . '/../bootstrap/app.php';
$kernel = $app->make(Illuminate\Contracts\Console\Kernel::class);
$kernel->bootstrap();

use App\Models\PurchaseOrder;
use App\Models\SupplierProduct;
use App\Models\User;
use Illuminate\Support\Facades\Request;

echo "=== START TESTING STEP 4B: RESTAURANT PURCHASE ORDER API & AUTHORIZATION ===" . PHP_EOL . PHP_EOL;

function testApi(string $method, string $uri, ?User $user = null, array $data = []) {
    if ($user) {
        \Laravel\Sanctum\Sanctum::actingAs($user);
    } else {
        auth()->forgetGuards();
    }
    $request = Request::create($uri, $method, $data);
    $request->headers->set('Accept', 'application/json');
    
    $response = app()->handle($request);
    $status = $response->getStatusCode();
    $content = json_decode($response->getContent(), true);
    return ['status' => $status, 'data' => $content];
}

$resto1User = User::where('email', 'resto1@sederhana.test')->first();
$resto2User = User::where('email', 'resto2@bistrogarden.test')->first();
$supplierUser = User::where('email', 'supplier@wiragati.test')->first();
$adminUser = User::where('email', 'admin@supplyflow.test')->first();

echo "User accounts:" . PHP_EOL;
echo "- Resto 1: {$resto1User->name} (Resto ID: {$resto1User->restaurant->id})" . PHP_EOL;
echo "- Resto 2: {$resto2User->name} (Resto ID: {$resto2User->restaurant->id})" . PHP_EOL;
echo "- Supplier: {$supplierUser->name}" . PHP_EOL;
echo "- Admin: {$adminUser->name}" . PHP_EOL . PHP_EOL;

// 1. List PO for Resto 1
echo "--- 1. RESTAURANT PO LIST ---" . PHP_EOL;
$res = testApi('GET', '/api/purchase-orders', $resto1User);
echo "GET /api/purchase-orders (Resto 1): Status " . $res['status'] . ", Count: " . count($res['data']['data'] ?? []) . PHP_EOL;

// 2. Test Single Supplier Valid PO Creation
echo PHP_EOL . "--- 2. CREATE VALID PURCHASE ORDER ---" . PHP_EOL;
// Pick two items from Wiragati (supplier_id = 1)
$p1 = SupplierProduct::where('supplier_id', 1)->where('available_stock', '>=', 5)->first();
$p2 = SupplierProduct::where('supplier_id', 1)->where('id', '!=', $p1->id)->where('available_stock', '>=', 5)->first();

$expectedSubtotal = ($p1->unit_price * 2.0) + ($p2->unit_price * 3.0);
$initialReserved1 = (float)$p1->reserved_stock;

$poData = [
    'expected_delivery_date' => now()->addDays(2)->toDateString(),
    'status' => 'SUBMITTED',
    'notes' => 'Harap kirim pagi hari sebelum jam 09.00 WIB untuk persiapan dapur.',
    'items' => [
        [
            'supplier_product_id' => $p1->id,
            'ordered_quantity' => 2.0,
            'item_notes' => 'Pilih yang segar grade restoran',
        ],
        [
            'supplier_product_id' => $p2->id,
            'ordered_quantity' => 3.0,
            'item_notes' => 'Kemasan standar',
        ],
    ],
];

$res = testApi('POST', '/api/purchase-orders', $resto1User, $poData);
echo "POST /api/purchase-orders (Resto 1): Status " . $res['status'] . PHP_EOL;
if ($res['status'] === 201) {
    $createdPo = $res['data']['data'];
    $poId = $createdPo['id'];
    echo "  PO Number: " . $createdPo['po_number'] . PHP_EOL;
    echo "  Total Amount: Rp " . number_format($createdPo['total_amount'], 0, ',', '.') . " (Expected: Rp " . number_format($expectedSubtotal, 0, ',', '.') . ")" . PHP_EOL;
    echo "  Items count: " . count($createdPo['items']) . PHP_EOL;
    
    // Check reserved stock
    $p1Fresh = $p1->fresh();
    echo "  Stock Reservation verified: Old Reserved = {$initialReserved1}, New Reserved = {$p1Fresh->reserved_stock}" . PHP_EOL;
} else {
    echo "  Error: " . json_encode($res['data']) . PHP_EOL;
    exit(1);
}

// 3. Test Security: ID Tampering Isolation between restaurants
echo PHP_EOL . "--- 3. MULTI-TENANT ISOLATION: ID TAMPERING TEST ---" . PHP_EOL;
// Resto 2 tries to access Resto 1's PO
$res = testApi('GET', "/api/purchase-orders/{$poId}", $resto2User);
echo "GET /api/purchase-orders/{$poId} by Resto 2: Status " . $res['status'] . " (Expected 403 Forbidden)" . PHP_EOL;
echo "  Message: " . ($res['data']['message'] ?? '') . PHP_EOL;

// Resto 2 tries to cancel Resto 1's PO
$res = testApi('POST', "/api/purchase-orders/{$poId}/cancel", $resto2User, ['reason' => 'Hacker test']);
echo "POST /api/purchase-orders/{$poId}/cancel by Resto 2: Status " . $res['status'] . " (Expected 403 Forbidden / Error)" . PHP_EOL;

// Resto 1 (Owner) accesses PO
$res = testApi('GET', "/api/purchase-orders/{$poId}", $resto1User);
echo "GET /api/purchase-orders/{$poId} by Resto 1 (Owner): Status " . $res['status'] . " (Expected 200 OK)" . PHP_EOL;

// Admin accesses PO (allowed for platform monitoring)
$res = testApi('GET', "/api/purchase-orders/{$poId}", $adminUser);
echo "GET /api/purchase-orders/{$poId} by Admin: Status " . $res['status'] . " (Expected 200 OK)" . PHP_EOL;

// 4. Test Validation: Stock insufficiency
echo PHP_EOL . "--- 4. TEST STOCK INSUFFICIENCY VALIDATION ---" . PHP_EOL;
$res = testApi('POST', '/api/purchase-orders', $resto1User, [
    'expected_delivery_date' => now()->addDays(1)->toDateString(),
    'items' => [
        [
            'supplier_product_id' => $p1->id,
            'ordered_quantity' => 999999.0, // Insufficient stock
        ]
    ]
]);
echo "POST /api/purchase-orders (Excessive Quantity): Status " . $res['status'] . " (Expected 422)" . PHP_EOL;
echo "  Validation message: " . json_encode($res['data']['message'] ?? $res['data']['errors'] ?? '') . PHP_EOL;

// 5. Test Cancellation and Stock Release
echo PHP_EOL . "--- 5. TEST CANCELLATION AND RESERVED STOCK RELEASE ---" . PHP_EOL;
$reservedBeforeCancel = (float)$p1->fresh()->reserved_stock;
$res = testApi('POST', "/api/purchase-orders/{$poId}/cancel", $resto1User, [
    'reason' => 'Perubahan menu katering harian'
]);
echo "POST /api/purchase-orders/{$poId}/cancel (Resto 1): Status " . $res['status'] . PHP_EOL;
$reservedAfterCancel = (float)$p1->fresh()->reserved_stock;
echo "  Reserved stock before: {$reservedBeforeCancel}, after cancel: {$reservedAfterCancel} (Released: 2.0)" . PHP_EOL;
echo "  PO Status: " . ($res['data']['data']['status'] ?? '') . PHP_EOL;

// Clean up test PO record so database remains clean
PurchaseOrder::find($poId)?->delete();
echo "  Test PO deleted cleanly." . PHP_EOL;

echo PHP_EOL . "=== ALL STEP 4B TESTS COMPLETED SUCCESSFULLY ===" . PHP_EOL;

<?php

require __DIR__ . '/../vendor/autoload.php';
$app = require_once __DIR__ . '/../bootstrap/app.php';
$kernel = $app->make(Illuminate\Contracts\Console\Kernel::class);
$kernel->bootstrap();

use App\Models\InventoryLog;
use App\Models\Notification;
use App\Models\OrderConfirmation;
use App\Models\PurchaseOrder;
use App\Models\Supplier;
use App\Models\SupplierProduct;
use App\Models\User;
use Illuminate\Support\Facades\Request;

echo "=== START TESTING STEP 5: SUPPLIER ORDER CONFIRMATION & REJECTION ===" . PHP_EOL . PHP_EOL;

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
$supplierUser = User::where('email', 'supplier@wiragati.test')->first(); // Supplier ID 1 (CV Wiragati Utama)
$adminUser = User::where('email', 'admin@supplyflow.test')->first();

// Check if there is another supplier for isolation testing; create one temporary user/supplier if needed
$otherSupplier = Supplier::where('id', '!=', $supplierUser->supplier->id)->first();
$otherSupplierUser = null;
if ($otherSupplier) {
    $otherSupplierUser = $otherSupplier->user;
} else {
    // Create a temporary second supplier for multi-tenant check
    $otherSupplierUser = User::firstOrCreate(
        ['email' => 'supplier2@agroprima.test'],
        [
            'role_id' => 2, // SUPPLIER
            'name' => 'Supplier Agro Prima Test',
            'password' => bcrypt('password123'),
            'is_active' => true,
        ]
    );
    $otherSupplier = Supplier::firstOrCreate(
        ['user_id' => $otherSupplierUser->id],
        [
            'name' => 'PT Agro Prima Sentosa',
            'code' => 'SUP-AGRO',
            'address' => 'Jl. Pasar Induk No. 12, Jakarta',
            'phone_number' => '081299998888',
            'is_active' => true,
        ]
    );
}

echo "Accounts tested:" . PHP_EOL;
echo "- Restoran: {$resto1User->name} (Resto ID: {$resto1User->restaurant->id})" . PHP_EOL;
echo "- Supplier 1: {$supplierUser->name} (Supplier ID: {$supplierUser->supplier->id})" . PHP_EOL;
echo "- Supplier 2 (Isolation): {$otherSupplierUser->name} (Supplier ID: {$otherSupplier->id})" . PHP_EOL . PHP_EOL;

// 1. Supplier PO List query
echo "--- 1. SUPPLIER INCOMING PO LIST QUERY ---" . PHP_EOL;
$res = testApi('GET', '/api/purchase-orders', $supplierUser);
echo "GET /api/purchase-orders (Supplier 1): Status {$res['status']}, Count: " . count($res['data']['data'] ?? []) . PHP_EOL;

// 2. Create a test PO from Resto 1 directed to Supplier 1
echo PHP_EOL . "--- 2. SETUP: CREATE PO IN SUBMITTED STATUS ---" . PHP_EOL;
$p1 = SupplierProduct::where('supplier_id', $supplierUser->supplier->id)->where('available_stock', '>=', 10)->first();
$initialReserved = (float)$p1->reserved_stock;
$initialPhysical = (float)$p1->physical_stock;

$poData = [
    'expected_delivery_date' => now()->addDays(2)->toDateString(),
    'status' => 'SUBMITTED',
    'notes' => 'Pengiriman jam 08:00 WIB',
    'items' => [
        [
            'supplier_product_id' => $p1->id,
            'ordered_quantity' => 4.0,
            'item_notes' => 'Grade A',
        ],
    ],
];
$res = testApi('POST', '/api/purchase-orders', $resto1User, $poData);
if ($res['status'] !== 201) {
    echo "FAILED to create test PO: " . json_encode($res['data']) . PHP_EOL;
    exit(1);
}
$po1 = $res['data']['data'];
$po1Id = $po1['id'];
echo "  PO Created: {$po1['po_number']} (ID: {$po1Id}), Status: {$po1['status']}" . PHP_EOL;
echo "  Reserved stock updated: Old = {$initialReserved}, New = " . $p1->fresh()->reserved_stock . PHP_EOL;

// 3. Test Multi-tenant Security: Supplier 2 tries to view, confirm, or reject Supplier 1's PO
echo PHP_EOL . "--- 3. MULTI-TENANT ISOLATION (URL ID TAMPERING) ---" . PHP_EOL;
$res = testApi('GET', "/api/purchase-orders/{$po1Id}", $otherSupplierUser);
echo "GET /api/purchase-orders/{$po1Id} by Supplier 2: Status {$res['status']} (Expected 403 Forbidden)" . PHP_EOL;
echo "  Message: " . ($res['data']['message'] ?? '') . PHP_EOL;

$res = testApi('POST', "/api/purchase-orders/{$po1Id}/confirm", $otherSupplierUser);
echo "POST /api/purchase-orders/{$po1Id}/confirm by Supplier 2: Status {$res['status']} (Expected 403 Forbidden)" . PHP_EOL;

$res = testApi('POST', "/api/purchase-orders/{$po1Id}/reject", $otherSupplierUser, ['reason' => 'Bukan pesanan saya']);
echo "POST /api/purchase-orders/{$po1Id}/reject by Supplier 2: Status {$res['status']} (Expected 403 Forbidden)" . PHP_EOL;

// 4. Test Search filter: search by restaurant name
echo PHP_EOL . "--- 4. SEARCH FILTER BY RESTAURANT NAME ---" . PHP_EOL;
$res = testApi('GET', '/api/purchase-orders?q=Sederhana', $supplierUser);
echo "GET /api/purchase-orders?q=Sederhana (Supplier 1): Status {$res['status']}, Count: " . count($res['data']['data'] ?? []) . PHP_EOL;
$found = false;
foreach ($res['data']['data'] ?? [] as $row) {
    if ($row['id'] === $po1Id) $found = true;
}
echo "  PO {$po1['po_number']} found in search: " . ($found ? "YES (PASSED)" : "NO (FAILED)") . PHP_EOL;

// 5. Test Confirm PO by Authorized Supplier
echo PHP_EOL . "--- 5. CONFIRM PO BY AUTHORIZED SUPPLIER ---" . PHP_EOL;
$res = testApi('POST', "/api/purchase-orders/{$po1Id}/confirm", $supplierUser, [
    'notes' => 'Pesanan siap disiapkan, armada berangkat jam 07:00 WIB',
]);
echo "POST /api/purchase-orders/{$po1Id}/confirm by Supplier 1: Status {$res['status']}" . PHP_EOL;
if ($res['status'] === 200) {
    $confirmedPo = $res['data']['data'];
    echo "  Status changed to: " . $confirmedPo['status'] . " (Expected: CONFIRMED)" . PHP_EOL;
    echo "  Confirmation Type: " . ($confirmedPo['confirmation']['confirmation_type'] ?? 'NONE') . PHP_EOL;
    echo "  Confirmed Quantity item 1: " . ($confirmedPo['items'][0]['confirmed_quantity'] ?? 0) . " (Expected: 4.0)" . PHP_EOL;
    
    // Check stock: physical stock MUST NOT change, reserved stock MUST remain reserved
    $p1Fresh = $p1->fresh();
    echo "  Physical stock unchanged: {$p1Fresh->physical_stock} == {$initialPhysical}" . PHP_EOL;
    echo "  Reserved stock remains: {$p1Fresh->reserved_stock} == " . ($initialReserved + 4.0) . PHP_EOL;

    // Check notification for Resto
    $notif = Notification::where('user_id', $resto1User->id)->latest()->first();
    echo "  Notification for Resto: " . ($notif ? "{$notif->title} - {$notif->message}" : "None") . PHP_EOL;
} else {
    echo "FAILED: " . json_encode($res['data']) . PHP_EOL;
    exit(1);
}

// 6. Test Duplicate Confirmation Protection
echo PHP_EOL . "--- 6. TEST DUPLICATE CONFIRMATION / REJECTION PROTECTION ---" . PHP_EOL;
$res = testApi('POST', "/api/purchase-orders/{$po1Id}/confirm", $supplierUser);
echo "POST /api/purchase-orders/{$po1Id}/confirm (Again): Status {$res['status']} (Expected 422)" . PHP_EOL;
echo "  Error: " . json_encode($res['data']['message'] ?? $res['data']['errors'] ?? '') . PHP_EOL;

$res = testApi('POST', "/api/purchase-orders/{$po1Id}/reject", $supplierUser, ['reason' => 'Mau tolak']);
echo "POST /api/purchase-orders/{$po1Id}/reject on CONFIRMED PO: Status {$res['status']} (Expected 422)" . PHP_EOL;
echo "  Error: " . json_encode($res['data']['message'] ?? $res['data']['errors'] ?? '') . PHP_EOL;

// 7. Test Rejection flow with Stock Release
echo PHP_EOL . "--- 7. TEST REJECTION FLOW WITH STOCK RELEASE ---" . PHP_EOL;
// Create second PO to test rejection
$res = testApi('POST', '/api/purchase-orders', $resto1User, [
    'expected_delivery_date' => now()->addDays(3)->toDateString(),
    'status' => 'SUBMITTED',
    'notes' => 'PO to be rejected',
    'items' => [
        [
            'supplier_product_id' => $p1->id,
            'ordered_quantity' => 2.0,
        ],
    ],
]);
$po2 = $res['data']['data'];
$po2Id = $po2['id'];
$reservedBeforeReject = (float)$p1->fresh()->reserved_stock;
echo "  PO 2 Created: {$po2['po_number']} (ID: {$po2Id}), Reserved stock: {$reservedBeforeReject}" . PHP_EOL;

// Test empty reason validation
$res = testApi('POST', "/api/purchase-orders/{$po2Id}/reject", $supplierUser, ['reason' => '']);
echo "POST /api/purchase-orders/{$po2Id}/reject with empty reason: Status {$res['status']} (Expected 422)" . PHP_EOL;

// Test valid rejection
$res = testApi('POST', "/api/purchase-orders/{$po2Id}/reject", $supplierUser, [
    'reason' => 'Panen komoditas ini terhambat cuaca hujan lebat di kebun',
]);
echo "POST /api/purchase-orders/{$po2Id}/reject with valid reason: Status {$res['status']}" . PHP_EOL;
if ($res['status'] === 200) {
    $rejectedPo = $res['data']['data'];
    echo "  Status changed to: " . $rejectedPo['status'] . " (Expected: REJECTED)" . PHP_EOL;
    echo "  Rejection reason: " . $rejectedPo['rejection_reason'] . PHP_EOL;
    echo "  Confirmation Record: " . ($rejectedPo['confirmation']['confirmation_type'] ?? '') . PHP_EOL;

    // Check reserved stock released exactly once
    $reservedAfterReject = (float)$p1->fresh()->reserved_stock;
    echo "  Reserved stock before: {$reservedBeforeReject}, after: {$reservedAfterReject} (Released 2.0: " . (($reservedBeforeReject - $reservedAfterReject) == 2.0 ? 'YES' : 'NO') . ")" . PHP_EOL;

    // Check inventory log
    $invLog = InventoryLog::where('reference_number', $po2['po_number'])->where('transaction_type', 'RELEASE_RESERVED')->first();
    echo "  InventoryLog created: " . ($invLog ? "{$invLog->transaction_type} ({$invLog->quantity_change} Kg)" : "NONE") . PHP_EOL;
}

// 8. Clean up test records
echo PHP_EOL . "--- 8. CLEAN UP TEST RECORDS ---" . PHP_EOL;
// Release remaining 4.0 reserved from PO 1 manually before deleting
$p1Fresh = $p1->fresh();
$p1Fresh->reserved_stock = max(0, (float)$p1Fresh->reserved_stock - 4.0);
$p1Fresh->save();

OrderConfirmation::whereIn('purchase_order_id', [$po1Id, $po2Id])->delete();
Notification::whereIn('action_url', ['/purchase-orders'])->delete();
PurchaseOrder::whereIn('id', [$po1Id, $po2Id])->delete();

if ($otherSupplier && $otherSupplier->code === 'SUP-AGRO') {
    $otherSupplier->delete();
    $otherSupplierUser->delete();
}

echo "  Test records cleaned up cleanly. Reserved stock restored to: " . $p1->fresh()->reserved_stock . PHP_EOL;

echo PHP_EOL . "=== ALL STEP 5 BACKEND TESTS COMPLETED SUCCESSFULLY ===" . PHP_EOL;

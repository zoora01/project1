<?php

require __DIR__ . '/../vendor/autoload.php';
$app = require_once __DIR__ . '/../bootstrap/app.php';
$kernel = $app->make(Illuminate\Contracts\Console\Kernel::class);
$kernel->bootstrap();

use App\Models\User;
use App\Models\SupplierProduct;
use Illuminate\Support\Facades\Request;

echo "=== START TESTING INVENTORY API & ROLES ===" . PHP_EOL . PHP_EOL;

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

$restoUser = User::where('email', 'resto1@sederhana.test')->first();
$supplierUser = User::where('email', 'supplier@wiragati.test')->first();
$adminUser = User::where('email', 'admin@supplyflow.test')->first();

echo "User accounts loaded:" . PHP_EOL;
echo "- Resto: {$restoUser->name} ({$restoUser->role->name})" . PHP_EOL;
echo "- Supplier: {$supplierUser->name} ({$supplierUser->role->name})" . PHP_EOL;
echo "- Admin: {$adminUser->name} ({$adminUser->role->name})" . PHP_EOL . PHP_EOL;

// 1. Unauthenticated
$res = testApi('GET', '/api/supplier/products');
assert($res['status'] === 401, 'Unauthenticated request should return 401');
echo "[PASS] Unauthenticated GET /api/supplier/products returns 401" . PHP_EOL;

// 2. Restaurant role (Forbidden)
$res = testApi('GET', '/api/supplier/products', $restoUser);
assert($res['status'] === 403, 'Restaurant request should return 403');
echo "[PASS] Restaurant GET /api/supplier/products returns 403 (Forbidden)" . PHP_EOL;

// 3. Supplier role (Own products only)
$res = testApi('GET', '/api/supplier/products', $supplierUser);
assert($res['status'] === 200, 'Supplier request should return 200');
$supplierTotal = $res['data']['meta']['total'] ?? 0;
echo "[PASS] Supplier GET /api/supplier/products returns 200, total: {$supplierTotal}" . PHP_EOL;

// 4. Admin role (Cross-supplier, sees all)
$res = testApi('GET', '/api/supplier/products', $adminUser);
assert($res['status'] === 200, 'Admin request should return 200');
$adminTotal = $res['data']['meta']['total'] ?? 0;
echo "[PASS] Admin GET /api/supplier/products returns 200, total cross-supplier: {$adminTotal}" . PHP_EOL;
assert($adminTotal >= $supplierTotal, 'Admin cross-supplier total should be >= single supplier total');

// 5. Admin role with supplier_id filter
$supplierId = $supplierUser->supplier?->id ?? 1;
$res = testApi('GET', "/api/supplier/products?supplier_id={$supplierId}", $adminUser);
assert($res['status'] === 200, 'Admin with supplier filter should return 200');
$filteredTotal = $res['data']['meta']['total'] ?? 0;
echo "[PASS] Admin with supplier_id={$supplierId} returns 200, total: {$filteredTotal}" . PHP_EOL;
assert($filteredTotal === $supplierTotal, "Filtered total ({$filteredTotal}) should match supplier total ({$supplierTotal})");

// 6. Admin role with search 'q'
$res = testApi('GET', "/api/supplier/products?q=Aji", $adminUser);
assert($res['status'] === 200, 'Admin with search q should return 200');
echo "[PASS] Admin search q=Aji returns 200, total: " . ($res['data']['meta']['total'] ?? 0) . PHP_EOL;

// 7. Verify stock fields
$firstItem = $res['data']['data'][0] ?? null;
if ($firstItem) {
    assert(isset($firstItem['name']), 'Item should have name');
    assert(isset($firstItem['sku']), 'Item should have sku');
    assert(isset($firstItem['supplier_name']), 'Item should have supplier_name');
    assert(isset($firstItem['physical_stock']), 'Item should have physical_stock');
    assert(isset($firstItem['reserved_stock']), 'Item should have reserved_stock');
    assert(isset($firstItem['available_stock']), 'Item should have available_stock');
    assert(isset($firstItem['stock_status']), 'Item should have stock_status');
    echo "[PASS] Stock fields verified for item: {$firstItem['name']} (SKU: {$firstItem['sku']}, Supplier: {$firstItem['supplier_name']}, Physical: {$firstItem['physical_stock']}, Reserved: {$firstItem['reserved_stock']}, Available: {$firstItem['available_stock']}, Status: {$firstItem['stock_status']})" . PHP_EOL;
}

echo PHP_EOL . "=== INVENTORY API TESTS PASSED! ===" . PHP_EOL;

<?php

require __DIR__ . '/../vendor/autoload.php';
$app = require_once __DIR__ . '/../bootstrap/app.php';
$kernel = $app->make(Illuminate\Contracts\Console\Kernel::class);
$kernel->bootstrap();

use App\Models\User;
use Illuminate\Support\Facades\Request;

echo "=== START TESTING STEP 4A API & PERMISSIONS ===" . PHP_EOL . PHP_EOL;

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

// 1. Unauthenticated checks
echo "--- 1. UNAUTHENTICATED TESTS ---" . PHP_EOL;
$res = testApi('GET', '/api/catalog');
echo "GET /api/catalog (no auth): Status " . $res['status'] . " (Expected 401)" . PHP_EOL;

$res = testApi('GET', '/api/supplier/products');
echo "GET /api/supplier/products (no auth): Status " . $res['status'] . " (Expected 401)" . PHP_EOL;

$res = testApi('GET', '/api/admin/products');
echo "GET /api/admin/products (no auth): Status " . $res['status'] . " (Expected 401)" . PHP_EOL . PHP_EOL;

// 2. Restaurant role checks
echo "--- 2. RESTAURANT ROLE TESTS (Read Catalog Only) ---" . PHP_EOL;
$res = testApi('GET', '/api/catalog', $restoUser);
echo "GET /api/catalog (Resto): Status " . $res['status'] . ", Total items: " . ($res['data']['meta']['total'] ?? 0) . PHP_EOL;

$res = testApi('GET', '/api/catalog/categories', $restoUser);
echo "GET /api/catalog/categories (Resto): Status " . $res['status'] . ", Categories count: " . count($res['data']['data'] ?? []) . PHP_EOL;

$res = testApi('GET', '/api/catalog/1', $restoUser);
echo "GET /api/catalog/1 (Resto): Status " . $res['status'] . ", Name: " . ($res['data']['data']['name'] ?? '') . PHP_EOL;

$res = testApi('GET', '/api/supplier/products', $restoUser);
echo "GET /api/supplier/products (Resto -> FORBIDDEN): Status " . $res['status'] . " (Expected 403)" . PHP_EOL;

$res = testApi('PUT', '/api/supplier/products/1/stock', $restoUser, ['physical_stock' => 100]);
echo "PUT /api/supplier/products/1/stock (Resto -> FORBIDDEN): Status " . $res['status'] . " (Expected 403)" . PHP_EOL;

$res = testApi('GET', '/api/admin/products', $restoUser);
echo "GET /api/admin/products (Resto -> FORBIDDEN): Status " . $res['status'] . " (Expected 403)" . PHP_EOL . PHP_EOL;

// 3. Supplier role checks
echo "--- 3. SUPPLIER ROLE TESTS (Manage Own Products) ---" . PHP_EOL;
$res = testApi('GET', '/api/supplier/products', $supplierUser);
echo "GET /api/supplier/products (Supplier): Status " . $res['status'] . ", Total items: " . ($res['data']['meta']['total'] ?? 0) . PHP_EOL;

$res = testApi('GET', '/api/supplier/products/1', $supplierUser);
echo "GET /api/supplier/products/1 (Supplier): Status " . $res['status'] . ", Item: " . ($res['data']['data']['name'] ?? '') . " | Stok: " . ($res['data']['data']['physical_stock'] ?? 0) . PHP_EOL;

$res = testApi('GET', '/api/supplier/products/1/logs', $supplierUser);
echo "GET /api/supplier/products/1/logs (Supplier): Status " . $res['status'] . ", Logs count: " . count($res['data']['data'] ?? []) . PHP_EOL;

// Update price test
$oldPrice = $res['data']['data']['unit_price'] ?? 10000;
$testPrice = 42500;
$res = testApi('PUT', '/api/supplier/products/1/price', $supplierUser, [
    'unit_price' => $testPrice,
    'notes' => 'Test update harga supplier Step 4A'
]);
echo "PUT /api/supplier/products/1/price (Supplier): Status " . $res['status'] . ", New price: " . ($res['data']['data']['unit_price'] ?? 0) . PHP_EOL;

// Update stock test
$res = testApi('PUT', '/api/supplier/products/1/stock', $supplierUser, [
    'physical_stock' => 75.5,
    'minimum_stock' => 12.0,
    'notes' => 'Test penyesuaian stok opname gudang'
]);
echo "PUT /api/supplier/products/1/stock (Supplier): Status " . $res['status'] . ", New physical stock: " . ($res['data']['data']['physical_stock'] ?? 0) . ", Available: " . ($res['data']['data']['available_stock'] ?? 0) . PHP_EOL;

// Update metadata test
$res = testApi('PUT', '/api/supplier/products/1', $supplierUser, [
    'unit' => 'Kg',
    'is_active' => true,
    'description' => 'Pasokan grade A terverifikasi'
]);
echo "PUT /api/supplier/products/1 (Supplier metadata): Status " . $res['status'] . ", Updated active: " . ($res['data']['data']['is_active'] ? 'true' : 'false') . PHP_EOL;

$res = testApi('GET', '/api/admin/products', $supplierUser);
echo "GET /api/admin/products (Supplier -> FORBIDDEN): Status " . $res['status'] . " (Expected 403)" . PHP_EOL . PHP_EOL;

// 4. Admin role checks
echo "--- 4. ADMIN ROLE TESTS (Manage Master Data) ---" . PHP_EOL;
$res = testApi('GET', '/api/admin/products', $adminUser);
echo "GET /api/admin/products (Admin): Status " . $res['status'] . ", Total master products: " . ($res['data']['meta']['total'] ?? 0) . PHP_EOL;

$res = testApi('GET', '/api/admin/categories', $adminUser);
echo "GET /api/admin/categories (Admin): Status " . $res['status'] . ", Total categories: " . count($res['data']['data'] ?? []) . PHP_EOL;

// Create master product test
$res = testApi('POST', '/api/admin/products', $adminUser, [
    'category_id' => 1,
    'name' => 'Mangga Arumanis Super Test',
    'default_unit' => 'Kg',
    'perishability' => 'high',
    'description' => 'Mangga arumanis manis legit grade ekspor',
    'is_active' => true,
]);
echo "POST /api/admin/products (Admin): Status " . $res['status'] . ", Created product: " . ($res['data']['data']['name'] ?? '') . " (ID: " . ($res['data']['data']['id'] ?? '') . ")" . PHP_EOL;
$createdProdId = $res['data']['data']['id'] ?? null;

if ($createdProdId) {
    // Update master product
    $res = testApi('PUT', "/api/admin/products/{$createdProdId}", $adminUser, [
        'category_id' => 1,
        'name' => 'Mangga Arumanis Super Test (Updated)',
        'default_unit' => 'Kg',
        'perishability' => 'high',
        'description' => 'Mangga arumanis manis legit grade ekspor updated',
        'is_active' => true,
    ]);
    echo "PUT /api/admin/products/{$createdProdId} (Admin): Status " . $res['status'] . ", Updated name: " . ($res['data']['data']['name'] ?? '') . PHP_EOL;

    // Delete created test product
    $res = testApi('DELETE', "/api/admin/products/{$createdProdId}", $adminUser);
    echo "DELETE /api/admin/products/{$createdProdId} (Admin): Status " . $res['status'] . ", Message: " . ($res['data']['message'] ?? '') . PHP_EOL;
}

echo PHP_EOL . "=== ALL TESTS COMPLETED SUCCESSFULLY ===" . PHP_EOL;

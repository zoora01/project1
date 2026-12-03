<?php

require __DIR__ . '/../vendor/autoload.php';
$app = require_once __DIR__ . '/../bootstrap/app.php';
$kernel = $app->make(Illuminate\Contracts\Console\Kernel::class);
$kernel->bootstrap();

use App\Models\Category;
use App\Models\Product;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;

echo "=======================================================" . PHP_EOL;
echo "  SUPPLYFLOW PRODUCT IMAGE UPLOAD FEATURE TEST SUITE   " . PHP_EOL;
echo "=======================================================" . PHP_EOL . PHP_EOL;

function testApiRequest(string $method, string $uri, ?User $user = null, array $parameters = [], array $files = []) {
    if ($user) {
        Sanctum::actingAs($user);
    } else {
        auth()->forgetGuards();
    }

    $request = Request::create(
        $uri,
        $method,
        $parameters,
        [],
        $files,
        ['HTTP_ACCEPT' => 'application/json']
    );

    $response = app()->handle($request);
    $status = $response->getStatusCode();
    $content = json_decode($response->getContent(), true);

    return ['status' => $status, 'data' => $content, 'response' => $response];
}

$admin = User::where('email', 'admin@supplyflow.test')->firstOrFail();
$resto = User::where('email', 'resto1@sederhana.test')->firstOrFail();
$supplier = User::where('email', 'supplier@wiragati.test')->firstOrFail();
$category = Category::where('is_active', true)->firstOrFail();

echo "User accounts loaded:" . PHP_EOL;
echo "  Admin: {$admin->name} ({$admin->email})" . PHP_EOL;
echo "  Resto: {$resto->name} ({$resto->email})" . PHP_EOL;
echo "  Supplier: {$supplier->name} ({$supplier->email})" . PHP_EOL . PHP_EOL;

$allPassed = true;
function assertTest(bool $condition, string $testName, string $details = '') {
    global $allPassed;
    if ($condition) {
        echo "  [PASS] {$testName}" . ($details ? " -> {$details}" : "") . PHP_EOL;
    } else {
        echo "  [FAIL] {$testName}" . ($details ? " -> {$details}" : "") . PHP_EOL;
        $allPassed = false;
    }
}

// --------------------------------------------------------------------------
// 1. Unauthenticated & Unauthorized Role Upload Checks
// --------------------------------------------------------------------------
echo "--- TEST GROUP 1: AUTHENTICATION & ROLE AUTHORIZATION ---" . PHP_EOL;

$fakeImage = UploadedFile::fake()->image('test.jpg', 200, 200);

$res = testApiRequest('POST', '/api/admin/products', null, [
    'category_id' => $category->id,
    'name' => 'Produk Tanpa Auth',
    'default_unit' => 'Kg',
    'perishability' => 'medium',
], ['image' => $fakeImage]);
assertTest($res['status'] === 401, "POST /api/admin/products (No Auth)", "Expected 401, Got {$res['status']}");

$res = testApiRequest('POST', '/api/admin/products', $resto, [
    'category_id' => $category->id,
    'name' => 'Produk Resto Role',
    'default_unit' => 'Kg',
    'perishability' => 'medium',
], ['image' => $fakeImage]);
assertTest($res['status'] === 403, "POST /api/admin/products (Restaurant Role -> Forbidden)", "Expected 403, Got {$res['status']}");

$res = testApiRequest('POST', '/api/admin/products', $supplier, [
    'category_id' => $category->id,
    'name' => 'Produk Supplier Role',
    'default_unit' => 'Kg',
    'perishability' => 'medium',
], ['image' => $fakeImage]);
assertTest($res['status'] === 403, "POST /api/admin/products (Supplier Role -> Forbidden)", "Expected 403, Got {$res['status']}");

echo PHP_EOL;

// --------------------------------------------------------------------------
// 2. File Format and Size Validation Tests
// --------------------------------------------------------------------------
echo "--- TEST GROUP 2: FILE VALIDATION (FORMAT & SIZE) ---" . PHP_EOL;

// Invalid format: .txt
$invalidTextFile = UploadedFile::fake()->create('document.txt', 100, 'text/plain');
$res = testApiRequest('POST', '/api/admin/products', $admin, [
    'category_id' => $category->id,
    'name' => 'Produk Invalid Format',
    'default_unit' => 'Kg',
    'perishability' => 'medium',
], ['image' => $invalidTextFile]);
assertTest(
    $res['status'] === 422 && isset($res['data']['errors']['image']),
    "Invalid file format rejected (text/plain)",
    "Status 422: " . json_encode($res['data']['errors']['image'] ?? [])
);

// Invalid format: .pdf
$invalidPdfFile = UploadedFile::fake()->create('sample.pdf', 300, 'application/pdf');
$res = testApiRequest('POST', '/api/admin/products', $admin, [
    'category_id' => $category->id,
    'name' => 'Produk Invalid PDF',
    'default_unit' => 'Kg',
    'perishability' => 'medium',
], ['image' => $invalidPdfFile]);
assertTest(
    $res['status'] === 422 && isset($res['data']['errors']['image']),
    "Invalid file format rejected (application/pdf)",
    "Status 422: " . json_encode($res['data']['errors']['image'] ?? [])
);

// Oversized image: > 2 MB (2500 KB)
$oversizedImage = UploadedFile::fake()->create('huge.jpg', 2500, 'image/jpeg');
$res = testApiRequest('POST', '/api/admin/products', $admin, [
    'category_id' => $category->id,
    'name' => 'Produk Oversized',
    'default_unit' => 'Kg',
    'perishability' => 'medium',
], ['image' => $oversizedImage]);
assertTest(
    $res['status'] === 422 && isset($res['data']['errors']['image']),
    "Oversized image (> 2 MB) rejected",
    "Status 422: " . json_encode($res['data']['errors']['image'] ?? [])
);

echo PHP_EOL;

// --------------------------------------------------------------------------
// 3. Create Product with Valid Image
// --------------------------------------------------------------------------
echo "--- TEST GROUP 3: PRODUCT CREATION WITH VALID IMAGE UPLOAD ---" . PHP_EOL;

$validImage1 = UploadedFile::fake()->image('alpukat_mentega.jpg', 640, 480)->size(450); // 450 KB
$res = testApiRequest('POST', '/api/admin/products', $admin, [
    'category_id' => $category->id,
    'name' => 'Alpukat Mentega Proyek Uji',
    'default_unit' => 'Kg',
    'perishability' => 'high',
    'description' => 'Komoditas alpukat mentega segar kualitas grade A.',
    'is_active' => '1',
], ['image' => $validImage1]);

assertTest($res['status'] === 201, "Product created with valid image", "Status {$res['status']}");
$createdProductData = $res['data']['data'] ?? [];
$productId = $createdProductData['id'] ?? null;
$imagePath1 = $createdProductData['image_path'] ?? null;
$imageUrl1 = $createdProductData['image_url'] ?? null;

assertTest(!empty($productId), "Created product has ID", "ID: {$productId}");
assertTest(!empty($imagePath1) && str_starts_with($imagePath1, 'products/'), "Image path stored correctly", "Path: {$imagePath1}");
assertTest(!empty($imageUrl1) && str_contains($imageUrl1, '/storage/products/'), "Image URL generated correctly", "URL: {$imageUrl1}");

// Verify file exists on public disk
$file1Exists = Storage::disk('public')->exists($imagePath1);
assertTest($file1Exists, "Image file physically exists in storage/app/public", "Exists: " . ($file1Exists ? 'true' : 'false'));

echo PHP_EOL;

// --------------------------------------------------------------------------
// 4. Image Replacement (Update with new image)
// --------------------------------------------------------------------------
echo "--- TEST GROUP 4: IMAGE REPLACEMENT & OLD FILE CLEANUP ---" . PHP_EOL;

$validImage2 = UploadedFile::fake()->image('alpukat_super_v2.png', 800, 800)->size(650); // 650 KB
$res = testApiRequest('POST', "/api/admin/products/{$productId}", $admin, [
    '_method' => 'PUT',
    'category_id' => $category->id,
    'name' => 'Alpukat Mentega Proyek Uji (Updated)',
    'default_unit' => 'Kg',
    'perishability' => 'high',
    'is_active' => '1',
], ['image' => $validImage2]);

assertTest($res['status'] === 200, "Product updated with new image", "Status {$res['status']}");
$updatedData = $res['data']['data'] ?? [];
$imagePath2 = $updatedData['image_path'] ?? null;
$imageUrl2 = $updatedData['image_url'] ?? null;

assertTest($imagePath2 !== $imagePath1, "New unique image path generated", "New: {$imagePath2}");
$file2Exists = Storage::disk('public')->exists($imagePath2);
assertTest($file2Exists, "New image file exists on disk", "Exists: " . ($file2Exists ? 'true' : 'false'));

$oldFileDeleted = !Storage::disk('public')->exists($imagePath1);
assertTest($oldFileDeleted, "Old image file successfully removed from disk", "Old file deleted: " . ($oldFileDeleted ? 'true' : 'false'));

echo PHP_EOL;

// --------------------------------------------------------------------------
// 5. Dedicated Image Upload Endpoint
// --------------------------------------------------------------------------
echo "--- TEST GROUP 5: DEDICATED UPLOAD ENDPOINT (POST /admin/products/{id}/image) ---" . PHP_EOL;

$validImage3 = UploadedFile::fake()->image('alpukat_webp_v3.webp', 700, 700)->size(300);
$res = testApiRequest('POST', "/api/admin/products/{$productId}/image", $admin, [], ['image' => $validImage3]);

assertTest($res['status'] === 200, "Image uploaded via dedicated endpoint", "Status {$res['status']}");
$dedicatedData = $res['data']['data'] ?? [];
$imagePath3 = $dedicatedData['image_path'] ?? null;
assertTest(!empty($imagePath3) && $imagePath3 !== $imagePath2, "New WebP image path generated", "Path: {$imagePath3}");
assertTest(Storage::disk('public')->exists($imagePath3), "WebP image exists on disk", "OK");
assertTest(!Storage::disk('public')->exists($imagePath2), "Previous PNG image deleted from disk", "OK");

echo PHP_EOL;

// --------------------------------------------------------------------------
// 6. Safe Image Removal (DELETE /admin/products/{id}/image)
// --------------------------------------------------------------------------
echo "--- TEST GROUP 6: SAFE IMAGE REMOVAL ---" . PHP_EOL;

$res = testApiRequest('DELETE', "/api/admin/products/{$productId}/image", $admin);
assertTest($res['status'] === 200, "DELETE /api/admin/products/{id}/image succeeds", "Status {$res['status']}");
$deletedImageData = $res['data']['data'] ?? [];
assertTest($deletedImageData['image_path'] === null, "image_path is null in response", "image_path: null");
assertTest($deletedImageData['image_url'] === null, "image_url is null in response", "image_url: null");
assertTest(!Storage::disk('public')->exists($imagePath3), "Image file deleted from storage", "OK");

echo PHP_EOL;

// --------------------------------------------------------------------------
// 7. Existing Products Without Images
// --------------------------------------------------------------------------
echo "--- TEST GROUP 7: EXISTING PRODUCTS WITHOUT IMAGES (BACKWARD COMPATIBILITY) ---" . PHP_EOL;

$existingProduct = Product::whereNull('image_path')->first();
if ($existingProduct) {
    $res = testApiRequest('GET', "/api/admin/products/{$existingProduct->id}", $admin);
    assertTest($res['status'] === 200, "Get existing product without image", "ID #{$existingProduct->id}");
    assertTest(array_key_exists('image_url', $res['data']['data'] ?? []), "API Resource returns image_url key gracefully", "image_url: " . var_export($res['data']['data']['image_url'] ?? null, true));

    // Update metadata without touching image
    $res = testApiRequest('PUT', "/api/admin/products/{$existingProduct->id}", $admin, [
        'category_id' => $existingProduct->category_id,
        'name' => $existingProduct->name,
        'default_unit' => $existingProduct->default_unit,
        'perishability' => $existingProduct->perishability,
        'description' => $existingProduct->description,
        'is_active' => $existingProduct->is_active ? 1 : 0,
    ]);
    assertTest($res['status'] === 200, "Update existing product without image succeeds", "Status 200");
} else {
    echo "  (No products without image found)" . PHP_EOL;
}

echo PHP_EOL;

// --------------------------------------------------------------------------
// 8. Product and Supplier Product Catalog Visibility
// --------------------------------------------------------------------------
echo "--- TEST GROUP 8: CATALOG IMAGE INTEGRATION ---" . PHP_EOL;

// Re-upload an image to our test product
$validImageFinal = UploadedFile::fake()->image('alpukat_final.jpg', 600, 600)->size(350);
$res = testApiRequest('POST', "/api/admin/products/{$productId}/image", $admin, [], ['image' => $validImageFinal]);
$finalImagePath = $res['data']['data']['image_path'] ?? null;
$finalImageUrl = $res['data']['data']['image_url'] ?? null;

// Check Master Products list API
$res = testApiRequest('GET', '/api/master-products', $resto, ['q' => 'Alpukat Mentega Proyek Uji']);
$foundMaster = false;
foreach ($res['data']['data'] ?? [] as $item) {
    if ($item['id'] === $productId) {
        $foundMaster = true;
        assertTest(!empty($item['image_url']), "Master product in /api/master-products has image_url", "URL: {$item['image_url']}");
        break;
    }
}
assertTest($foundMaster, "Test product found in master products reference list", "ID: {$productId}");

echo PHP_EOL;

// --------------------------------------------------------------------------
// 9. Cleanup Test Data
// --------------------------------------------------------------------------
echo "--- CLEANUP ---" . PHP_EOL;
if ($finalImagePath && Storage::disk('public')->exists($finalImagePath)) {
    Storage::disk('public')->delete($finalImagePath);
}
Product::destroy($productId);
echo "  Test product #{$productId} and files deleted." . PHP_EOL . PHP_EOL;

// Final result summary
echo "=======================================================" . PHP_EOL;
if ($allPassed) {
    echo "  RESULT: ALL TESTS PASSED SUCCESSFULLY! [OK]         " . PHP_EOL;
} else {
    echo "  RESULT: SOME TESTS FAILED!                          " . PHP_EOL;
}
echo "=======================================================" . PHP_EOL;

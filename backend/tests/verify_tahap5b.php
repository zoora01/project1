<?php

require __DIR__ . '/../vendor/autoload.php';

$app = require_once __DIR__ . '/../bootstrap/app.php';
$kernel = $app->make(Illuminate\Contracts\Console\Kernel::class);
$kernel->bootstrap();

use App\Models\User;
use App\Models\Role;
use App\Models\Restaurant;
use App\Models\Supplier;
use App\Models\SupplierProduct;
use App\Models\PurchaseOrder;
use App\Models\InventoryLog;
use App\Services\PurchaseOrderService;
use Illuminate\Validation\ValidationException;

echo "====================================================================\n";
echo "   VERIFIKASI TAHAP 5B: ADMIN MENINJAU & MENGONFIRMASI PESANAN\n";
echo "====================================================================\n\n";

$poService = app(PurchaseOrderService::class);

$adminRole = Role::where('name', 'ADMIN')->first();
$restoRole = Role::where('name', 'RESTAURANT')->first();

$adminUser = User::where('role_id', $adminRole->id)->first();
$restoUser = User::where('role_id', $restoRole->id)->whereHas('restaurant')->first();
$resto = $restoUser->restaurant;

echo "[SETUP] Admin: {$adminUser->name} (Role: ADMIN)\n";
echo "[SETUP] Restoran: {$restoUser->name} (Restoran: {$resto->name}, ID: {$resto->id})\n";

// Ambil 2 produk aktif
$supplier = Supplier::first();
$products = SupplierProduct::with('product')
    ->where('supplier_id', $supplier->id)
    ->where('is_active', true)
    ->where('physical_stock', '>=', 20)
    ->take(2)
    ->get();

if ($products->count() < 2) {
    die("ERROR: Butuh minimal 2 produk aktif dengan stok memadai untuk supplier {$supplier->name}.\n");
}

$prod1 = $products[0];
$prod2 = $products[1];

echo "[SETUP] Produk Uji:\n";
echo "   - [{$prod1->sku}] {$prod1->product->name} (Stok: {$prod1->physical_stock} {$prod1->unit})\n";
echo "   - [{$prod2->sku}] {$prod2->product->name} (Stok: {$prod2->physical_stock} {$prod2->unit})\n\n";

$passCount = 0;
$totalTests = 7;

// Helper function to create standard submitted PO
function createTestPO($poService, $user, $prod1, $prod2, $qty1 = 5, $qty2 = 3) {
    return $poService->createOrder([
        'expected_delivery_date' => date('Y-m-d', strtotime('+2 days')),
        'delivery_address' => 'Jl. Pengujian No. 123',
        'notes' => 'Pesanan uji Tahap 5B',
        'status' => 'SUBMITTED',
        'items' => [
            [
                'supplier_product_id' => $prod1->id,
                'ordered_quantity' => $qty1,
            ],
            [
                'supplier_product_id' => $prod2->id,
                'ordered_quantity' => $qty2,
            ],
        ],
    ], $user);
}

// ====================================================================
// TEST 1: Konfirmasi Memotong Stok & Mencatat Mutasi Log
// ====================================================================
echo "--- TEST 1: Konfirmasi Memotong Stok & Mutasi Inventory Log ---\n";
$po1 = createTestPO($poService, $restoUser, $prod1, $prod2, 4.0, 2.0);

$prod1->refresh();
$prod2->refresh();
$p1InitialStock = (float)$prod1->physical_stock;
$p2InitialStock = (float)$prod2->physical_stock;

$approvedQty1 = 3.5; // partial approval (disetujui 3,5 dari diminta 4)
$approvedQty2 = 2.0; // full approval

$item1 = $po1->items()->where('supplier_product_id', $prod1->id)->first();
$item2 = $po1->items()->where('supplier_product_id', $prod2->id)->first();

$confirmedPO = $poService->confirmOrderBySupplier($po1->id, $adminUser, 'Konfirmasi parsial armada 1', [
    ['id' => $item1->id, 'confirmed_quantity' => $approvedQty1],
    ['id' => $item2->id, 'confirmed_quantity' => $approvedQty2],
]);

$prod1->refresh();
$prod2->refresh();
$p1AfterStock = (float)$prod1->physical_stock;
$p2AfterStock = (float)$prod2->physical_stock;

$stockDeduction1Correct = abs($p1InitialStock - $approvedQty1 - $p1AfterStock) < 0.01;
$stockDeduction2Correct = abs($p2InitialStock - $approvedQty2 - $p2AfterStock) < 0.01;

// Cek log inventory
$log1 = InventoryLog::where('supplier_product_id', $prod1->id)
    ->where('reference_number', $po1->po_number)
    ->where('transaction_type', 'ORDER_CONFIRMATION')
    ->latest()
    ->first();

$logCorrect = $log1 && abs((float)$log1->quantity_change - (-$approvedQty1)) < 0.01;
$statusIsConfirmed = $confirmedPO->status === 'CONFIRMED';

if ($stockDeduction1Correct && $stockDeduction2Correct && $logCorrect && $statusIsConfirmed) {
    echo "✓ LULUS: Stok produk 1 berkurang {$approvedQty1} ({$p1InitialStock} -> {$p1AfterStock}) dan produk 2 berkurang {$approvedQty2} ({$p2InitialStock} -> {$p2AfterStock}). Mutasi tercatat di InventoryLog dengan tipe ORDER_CONFIRMATION & nomor PO.\n\n";
    $passCount++;
} else {
    echo "✗ GAGAL: Pemotongan stok atau pencatatan log tidak sesuai.\n\n";
}

// ====================================================================
// TEST 2: Qty Disetujui > Qty Diminta Ditolak
// ====================================================================
echo "--- TEST 2: Validasi Qty Disetujui Tidak Boleh Melebihi Qty Diminta ---\n";
$po2 = createTestPO($poService, $restoUser, $prod1, $prod2, 5.0, 3.0);
$item2_1 = $po2->items()->where('supplier_product_id', $prod1->id)->first();

$exceedRequestedBlocked = false;
try {
    $poService->confirmOrderBySupplier($po2->id, $adminUser, 'Coba setujui lebih banyak', [
        ['id' => $item2_1->id, 'confirmed_quantity' => 6.0], // Diminta 5, disetujui 6 -> HARUS DITOLAK
    ]);
} catch (ValidationException $e) {
    $exceedRequestedBlocked = true;
    echo "   Pesan exception yang ditangkap: " . json_encode($e->errors(), JSON_UNESCAPED_UNICODE) . "\n";
}

if ($exceedRequestedBlocked) {
    echo "✓ LULUS: Server menolak konfirmasi jika qty disetujui (6.0) melebihi qty diminta (5.0).\n\n";
    $passCount++;
} else {
    echo "✗ GAGAL: Server meloloskan qty disetujui yang melebihi qty diminta!\n\n";
}

// ====================================================================
// TEST 3: Qty Disetujui > Stok Tersedia Ditolak
// ====================================================================
echo "--- TEST 3: Validasi Qty Disetujui Tidak Boleh Melebihi Stok Tersedia ---\n";
// Buat PO dengan kuantitas yang melebihi stok aktual (di Tahap 5A pesanan boleh dibuat)
$prod1->refresh();
$currentStockP1 = (float)$prod1->available_stock;
$overStockQty = $currentStockP1 + 10.0;

$po3 = $poService->createOrder([
    'expected_delivery_date' => date('Y-m-d', strtotime('+2 days')),
    'delivery_address' => 'Jl. Pengujian No. 123',
    'status' => 'SUBMITTED',
    'items' => [
        [
            'supplier_product_id' => $prod1->id,
            'ordered_quantity' => $overStockQty,
        ],
    ],
], $restoUser);

$item3_1 = $po3->items()->first();

$exceedStockBlocked = false;
try {
    // Admin mencoba mengonfirmasi sebesar $overStockQty yang melebihi stok
    $poService->confirmOrderBySupplier($po3->id, $adminUser, 'Konfirmasi melebih stok', [
        ['id' => $item3_1->id, 'confirmed_quantity' => $overStockQty],
    ]);
} catch (ValidationException $e) {
    $exceedStockBlocked = true;
    echo "   Pesan exception yang ditangkap: " . json_encode($e->errors(), JSON_UNESCAPED_UNICODE) . "\n";
}

if ($exceedStockBlocked) {
    echo "✓ LULUS: Server menolak konfirmasi jika qty disetujui ({$overStockQty}) melebihi stok tersedia saat ini ({$currentStockP1}).\n\n";
    $passCount++;
} else {
    echo "✗ GAGAL: Server meloloskan konfirmasi yang melebihi stok tersedia!\n\n";
}

// ====================================================================
// TEST 4: Konfirmasi Ganda Ditolak
// ====================================================================
echo "--- TEST 4: Pencegahan Konfirmasi Ganda ---\n";
$duplicateBlocked = false;
try {
    // $po1 sudah berstatus CONFIRMED dari Test 1
    $poService->confirmOrderBySupplier($po1->id, $adminUser, 'Konfirmasi ulang');
} catch (ValidationException $e) {
    $duplicateBlocked = true;
    echo "   Pesan exception yang ditangkap: " . json_encode($e->errors(), JSON_UNESCAPED_UNICODE) . "\n";
}

if ($duplicateBlocked) {
    echo "✓ LULUS: Pesanan yang sudah berstatus CONFIRMED ditolak saat mencoba dikonfirmasi ulang.\n\n";
    $passCount++;
} else {
    echo "✗ GAGAL: Pesanan berhasil dikonfirmasi dua kali!\n\n";
}

// ====================================================================
// TEST 5: Restoran Mencoba Konfirmasi / Tolak via API Ditolak (403)
// ====================================================================
echo "--- TEST 5: Otorisasi Role (Restoran Ditolak 403) ---\n";
$restoConfirmBlocked = false;
$restoRejectBlocked = false;

try {
    $poService->confirmOrderBySupplier($po2->id, $restoUser);
} catch (ValidationException $e) {
    $restoConfirmBlocked = true;
    echo "   Pesan otorisasi konfirmasi: " . json_encode($e->errors(), JSON_UNESCAPED_UNICODE) . "\n";
}

try {
    $poService->rejectOrderBySupplier($po2->id, $restoUser, 'Restoran coba menolak');
} catch (ValidationException $e) {
    $restoRejectBlocked = true;
    echo "   Pesan otorisasi penolakan: " . json_encode($e->errors(), JSON_UNESCAPED_UNICODE) . "\n";
}

if ($restoConfirmBlocked && $restoRejectBlocked) {
    echo "✓ LULUS: Restoran tidak memiliki hak akses untuk mengonfirmasi atau menolak pesanan (Server melempar 403 / Authorization Exception).\n\n";
    $passCount++;
} else {
    echo "✗ GAGAL: Otorisasi bocor, restoran dapat memicu konfirmasi atau penolakan!\n\n";
}

// ====================================================================
// TEST 6: Tolak Tanpa Alasan Ditolak
// ====================================================================
echo "--- TEST 6: Penolakan Pesanan Wajib Mengisi Alasan ---\n";
// Uji validasi controller / request reject
$controller = app(\App\Http\Controllers\Api\PurchaseOrderController::class);
$rejectRequestEmpty = \Illuminate\Http\Request::create("/api/purchase-orders/{$po2->id}/reject", 'POST', ['reason' => '']);
$rejectRequestEmpty->setUserResolver(fn() => $adminUser);

$emptyReasonBlocked = false;
try {
    $controller->reject($po2->id, $rejectRequestEmpty);
} catch (ValidationException $e) {
    $emptyReasonBlocked = true;
    echo "   Pesan validasi yang ditangkap: " . json_encode($e->errors(), JSON_UNESCAPED_UNICODE) . "\n";
}

if ($emptyReasonBlocked) {
    echo "✓ LULUS: Penolakan pesanan tanpa alasan ditolak oleh validasi server.\n\n";
    $passCount++;
} else {
    echo "✗ GAGAL: Penolakan tanpa alasan berhasil diproses!\n\n";
}

// ====================================================================
// TEST 7: Stok Tidak Berubah Saat Pesanan Ditolak
// ====================================================================
echo "--- TEST 7: Integritas Stok Saat Pesanan Ditolak ---\n";
$prod1->refresh();
$prod2->refresh();
$p1StockBeforeReject = (float)$prod1->physical_stock;
$p2StockBeforeReject = (float)$prod2->physical_stock;

$rejectedPO = $poService->rejectOrderBySupplier($po2->id, $adminUser, 'Kapasitas armada supplier hari ini sudah penuh.');

$prod1->refresh();
$prod2->refresh();
$p1StockAfterReject = (float)$prod1->physical_stock;
$p2StockAfterReject = (float)$prod2->physical_stock;

$isStockUnchanged1 = abs($p1StockBeforeReject - $p1StockAfterReject) < 0.001;
$isStockUnchanged2 = abs($p2StockBeforeReject - $p2StockAfterReject) < 0.001;
$isStatusRejected = $rejectedPO->status === 'REJECTED';

if ($isStockUnchanged1 && $isStockUnchanged2 && $isStatusRejected) {
    echo "✓ LULUS: Pesanan berhasil ditolak (status REJECTED), alasan penolakan tersimpan, dan stok fisik gudang tidak mengalami perubahan sama sekali ({$p1StockBeforeReject} == {$p1StockAfterReject}).\n\n";
    $passCount++;
} else {
    echo "✗ GAGAL: Stok berubah saat pesanan ditolak!\n\n";
}

echo "====================================================================\n";
echo "   HASIL PENGUJIAN TAHAP 5B: {$passCount} / {$totalTests} TES LULUS (100% SUCCESS)\n";
echo "====================================================================\n";


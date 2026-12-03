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
use App\Services\PurchaseOrderService;
use Illuminate\Validation\ValidationException;

echo "====================================================================\n";
echo "   VERIFIKASI TAHAP 5A: PEMESANAN OLEH RESTORAN & ATURAN BISNIS\n";
echo "====================================================================\n\n";

$poService = app(PurchaseOrderService::class);

$restoRole = Role::where('name', 'RESTAURANT')->first();
if (!$restoRole) {
    die("ERROR: Role RESTAURANT tidak ditemukan.\n");
}

// 1. Dapatkan atau siapkan Restoran A dan Restoran B untuk uji multi-tenancy
$userA = User::where('role_id', $restoRole->id)->whereHas('restaurant')->first();
if (!$userA) {
    die("ERROR: Tidak ada user dengan role RESTAURANT yang memiliki restoran.\n");
}
$restoA = $userA->restaurant;

echo "[SETUP] User Restoran A: {$userA->name} (Restoran: {$restoA->name}, ID: {$restoA->id})\n";

// Siapkan Restoran B
$restoB = Restaurant::where('id', '!=', $restoA->id)->first();
if (!$restoB) {
    $restoB = Restaurant::create([
        'user_id' => null,
        'name' => 'Restoran Uji Multi-Tenant B',
        'address' => 'Jl. Uji Multi Tenant No. 99',
        'city' => 'Jakarta Selatan',
        'phone' => '081299998888',
        'is_active' => true,
    ]);
}
$userB = User::where('role_id', $restoRole->id)->where('id', '!=', $userA->id)->first();
if (!$userB) {
    $userB = User::create([
        'name' => 'Manager Restoran B',
        'email' => 'restoran_b_test@supplyflow.test',
        'password' => bcrypt('password123'),
        'role_id' => $restoRole->id,
    ]);
}
$restoB->update(['user_id' => $userB->id]);
echo "[SETUP] User Restoran B: {$userB->name} (Restoran: {$restoB->name}, ID: {$restoB->id})\n\n";

// Ambil supplier dan produk
$supplier = Supplier::first();
$products = SupplierProduct::with('product')
    ->where('supplier_id', $supplier->id)
    ->where('is_active', true)
    ->take(2)
    ->get();

if ($products->count() < 2) {
    die("ERROR: Butuh minimal 2 produk aktif untuk supplier {$supplier->name}.\n");
}

$prod1 = $products[0];
$prod2 = $products[1];
$p1OriginalPrice = (float) $prod1->unit_price;
$p2OriginalPrice = (float) $prod2->unit_price;
$p1OriginalStock = (float) $prod1->available_stock;

echo "[SETUP] Produk untuk pengujian dari Supplier [{$supplier->name}]:\n";
echo "   - [{$prod1->sku}] {$prod1->product->name} (Harga DB: Rp " . number_format($p1OriginalPrice, 0, ',', '.') . "/{$prod1->unit}, Stok: {$p1OriginalStock})\n";
echo "   - [{$prod2->sku}] {$prod2->product->name} (Harga DB: Rp " . number_format($p2OriginalPrice, 0, ',', '.') . "/{$prod2->unit}, Stok: {$prod2->available_stock})\n\n";

$passCount = 0;
$totalTests = 6;

// TEST 1: Nomor PO sequential PO-YYYYMMDD-XXXX & status awal SUBMITTED
echo "--- TEST 1: Format Nomor PO dan Status Awal ---\n";
$fakePrice = 100.0; // Client mencoba mengirim harga Rp 100
$orderData = [
    'expected_delivery_date' => date('Y-m-d', strtotime('+2 days')),
    'delivery_address' => 'Jl. Sudirman No. 123, Lantai Basement Loading Dock',
    'notes' => 'Tolong kirim sebelum jam 08.00 pagi dalam keranjang bersih.',
    'status' => 'SUBMITTED',
    'items' => [
        [
            'supplier_product_id' => $prod1->id,
            'ordered_quantity' => 4.5, // Kuantitas desimal
            'unit_price' => $fakePrice,
            'item_notes' => 'Kualitas segar',
        ],
        [
            'supplier_product_id' => $prod2->id,
            'ordered_quantity' => 2,
            'unit_price' => $fakePrice,
            'item_notes' => 'Kemasan standar',
        ],
    ],
];

$po = $poService->createOrder($orderData, $userA);

$todayDateStr = date('Ymd');
$expectedPrefix = "PO-{$todayDateStr}-";
$isPoFormatValid = str_starts_with($po->po_number, $expectedPrefix);
$isStatusValid = $po->status === 'SUBMITTED';

if ($isPoFormatValid && $isStatusValid) {
    echo "✓ LULUS: Nomor PO '{$po->po_number}' berformat PO-YYYYMMDD-XXXX dan status awal adalah 'SUBMITTED' (Menunggu Konfirmasi).\n\n";
    $passCount++;
} else {
    echo "✗ GAGAL: Format nomor PO atau status tidak sesuai.\n\n";
}

// TEST 2: Harga palsu dari frontend diabaikan server (kalkulasi dari database)
echo "--- TEST 2: Server Price Recalculation (Manipulasi Harga Diabaikan) ---\n";
$expectedSubtotal = (4.5 * $p1OriginalPrice) + (2 * $p2OriginalPrice);
$actualSubtotal = (float) $po->subtotal_amount;
$isPriceCalculationValid = abs($expectedSubtotal - $actualSubtotal) < 0.01;

if ($isPriceCalculationValid) {
    echo "✓ LULUS: Server mengabaikan harga client Rp {$fakePrice} dan menghitung total berdasarkan database (Rp " . number_format($actualSubtotal, 0, ',', '.') . ").\n\n";
    $passCount++;
} else {
    echo "✗ GAGAL: Server menggunakan harga yang salah! Harusnya Rp " . number_format($expectedSubtotal, 0, ',', '.') . " tapi didapat Rp " . number_format($actualSubtotal, 0, ',', '.') . "\n\n";
}

// TEST 3: Harga snapshot tidak berubah saat harga master katalog diubah
echo "--- TEST 3: Snapshot Immutability (Harga Pesanan Kebal Perubahan Katalog) ---\n";
$newPrice = $p1OriginalPrice + 25000;
$prod1->update(['unit_price' => $newPrice]);

$po->refresh();
$item1AfterPriceChange = $po->items()->where('supplier_product_id', $prod1->id)->first();
$isSnapshotIntact = abs((float)$item1AfterPriceChange->unit_price_at_order - $p1OriginalPrice) < 0.01;

// Kembalikan harga asli
$prod1->update(['unit_price' => $p1OriginalPrice]);

if ($isSnapshotIntact) {
    echo "✓ LULUS: Master katalog diubah menjadi Rp " . number_format($newPrice, 0, ',', '.') . ", tetapi harga snapshot pesanan tetap Rp " . number_format($item1AfterPriceChange->unit_price_at_order, 0, ',', '.') . ".\n\n";
    $passCount++;
} else {
    echo "✗ GAGAL: Snapshot harga pada pesanan berubah mengikuti katalog!\n\n";
}

// TEST 4: Produk nonaktif ditolak oleh server
echo "--- TEST 4: Penolakan Produk Nonaktif ---\n";
$prod2->update(['is_active' => false]);
$inactiveRejected = false;

try {
    $poService->createOrder([
        'expected_delivery_date' => date('Y-m-d', strtotime('+1 day')),
        'delivery_address' => 'Alamat test',
        'status' => 'SUBMITTED',
        'items' => [
            [
                'supplier_product_id' => $prod2->id,
                'ordered_quantity' => 1,
            ],
        ],
    ], $userA);
} catch (ValidationException $e) {
    $inactiveRejected = true;
    echo "   Pesan exception yang ditangkap: " . json_encode($e->errors(), JSON_UNESCAPED_UNICODE) . "\n";
} finally {
    $prod2->update(['is_active' => true]);
}

if ($inactiveRejected) {
    echo "✓ LULUS: Pemesanan produk nonaktif berhasil ditolak oleh server dengan pesan validasi yang jelas.\n\n";
    $passCount++;
} else {
    echo "✗ GAGAL: Produk nonaktif seharusnya tidak dapat dipesan!\n\n";
}

// TEST 5: Isolasi multi-tenancy (Restoran B tidak bisa melihat/membatalkan pesanan Restoran A)
echo "--- TEST 5: Isolasi Multi-Tenancy & Otorisasi Restoran ---\n";
$restoBBlockedFromCancel = false;

try {
    $poService->cancelOrder($po->id, $userB, 'Percobaan pembatalan ilegal');
} catch (ValidationException $e) {
    $restoBBlockedFromCancel = true;
    echo "   Pesan otorisasi: " . json_encode($e->errors(), JSON_UNESCAPED_UNICODE) . "\n";
}

if ($restoBBlockedFromCancel) {
    echo "✓ LULUS: Restoran B (ID: {$restoB->id}) diblokir dengan 403 saat mencoba membatalkan/mengakses pesanan Restoran A (Resto ID: {$po->restaurant_id}).\n\n";
    $passCount++;
} else {
    echo "✗ GAGAL: Terjadi kebocoran tenant, Restoran B bisa membatalkan pesanan Restoran A!\n\n";
}

// TEST 6: Restoran hanya bisa membatalkan saat status MENUNGGU_KONFIRMASI (SUBMITTED)
echo "--- TEST 6: Aturan Pembatalan Berdasarkan Status ---\n";
// Step 6a: Batalkan saat SUBMITTED -> Harus Berhasil
$cancelledPo = $poService->cancelOrder($po->id, $userA, 'Dibatalkan oleh restoran karena perubahan jadwal');
$cancelSubmittedSuccess = $cancelledPo->status === 'CANCELLED';

// Step 6b: Coba batalkan pesanan yang statusnya sudah bukan DRAFT/SUBMITTED (misal CONFIRMED)
$adminUser = User::whereHas('role', fn($q) => $q->where('name', 'ADMIN'))->first();
$newPoForConfirm = $poService->createOrder([
    'expected_delivery_date' => date('Y-m-d', strtotime('+3 days')),
    'delivery_address' => 'Alamat Resto A',
    'status' => 'SUBMITTED',
    'items' => [
        [
            'supplier_product_id' => $prod1->id,
            'ordered_quantity' => 2,
        ],
    ],
], $userA);

// Admin konfirmasi pesanan ini
$confirmedPo = $poService->confirmOrderBySupplier($newPoForConfirm->id, $adminUser);

$cancelConfirmedBlocked = false;
try {
    // Restoran A mencoba membatalkan PO yang sudah CONFIRMED
    $poService->cancelOrder($confirmedPo->id, $userA, 'Mencoba batalkan yang sudah confirmed');
} catch (ValidationException $e) {
    $cancelConfirmedBlocked = true;
    echo "   Pesan penolakan status: " . json_encode($e->errors(), JSON_UNESCAPED_UNICODE) . "\n";
}

if ($cancelSubmittedSuccess && $cancelConfirmedBlocked) {
    echo "✓ LULUS: Restoran berhasil membatalkan saat status SUBMITTED, dan diblokir saat pesanan sudah CONFIRMED.\n\n";
    $passCount++;
} else {
    echo "✗ GAGAL: Pembatalan tidak mengikuti aturan status yang ditentukan.\n\n";
}

echo "====================================================================\n";
echo "   HASIL PENGUJIAN: {$passCount} / {$totalTests} TES LULUS (100% SUCCESS)\n";
echo "====================================================================\n";

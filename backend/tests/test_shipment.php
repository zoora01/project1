<?php

require __DIR__ . '/../vendor/autoload.php';
$app = require_once __DIR__ . '/../bootstrap/app.php';
$kernel = $app->make(Illuminate\Contracts\Console\Kernel::class);
$kernel->bootstrap();

use App\Models\InventoryLog;
use App\Models\Notification;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use App\Models\Shipment;
use App\Models\ShipmentItem;
use App\Models\Supplier;
use App\Models\SupplierProduct;
use App\Models\User;
use Illuminate\Support\Facades\Request;

echo "=== START VALIDASI AKHIR STEP 6: SHIPMENT MANAGEMENT & INVENTORY LIFECYCLE ===" . PHP_EOL . PHP_EOL;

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

$pass = 0;
$fail = 0;

function assertTest(bool $cond, string $desc, string $failDetail = '') {
    global $pass, $fail;
    if ($cond) {
        $pass++;
        echo "  [PASS] {$desc}" . PHP_EOL;
    } else {
        $fail++;
        echo "  [FAIL] {$desc}" . ($failDetail ? " -> {$failDetail}" : '') . PHP_EOL;
    }
}

// ─── 1. Load User Accounts ──────────────────────────────────────────────────
$resto1User = User::where('email', 'resto1@sederhana.test')->first();
$resto2User = User::where('email', 'resto2@bistrogarden.test')->first();
$supplierUser = User::where('email', 'supplier@wiragati.test')->first();
$adminUser = User::where('email', 'admin@supplyflow.test')->first();

if (!$resto1User || !$resto2User || !$supplierUser || !$adminUser) {
    echo "[FATAL] Akun uji dasar tidak ditemukan di database!" . PHP_EOL;
    exit(1);
}

// Check or create Supplier 2 for multi-tenant isolation testing
$otherSupplier = Supplier::where('id', '!=', $supplierUser->supplier->id)->first();
$otherSupplierUser = null;
if ($otherSupplier && $otherSupplier->user) {
    $otherSupplierUser = $otherSupplier->user;
} else {
    $otherSupplierUser = User::firstOrCreate(
        ['email' => 'supplier2@agroprima.test'],
        [
            'role_id' => 2,
            'name' => 'Supplier Agro Prima Test',
            'password' => bcrypt('password'),
            'phone_number' => '081299998888',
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
            'contact_person' => 'Bpk. Hendra',
            'bank_name' => 'BCA',
            'bank_account_number' => '1234567890',
            'bank_account_holder' => 'PT Agro Prima Sentosa',
            'is_active' => true,
        ]
    );
}

echo "Akun Pengujian:" . PHP_EOL;
echo "- Supplier 1 : {$supplierUser->name} (Supplier ID: {$supplierUser->supplier->id})" . PHP_EOL;
echo "- Supplier 2 : {$otherSupplierUser->name} (Supplier ID: {$otherSupplier->id})" . PHP_EOL;
echo "- Restoran 1 : {$resto1User->name} (Resto ID: {$resto1User->restaurant->id})" . PHP_EOL;
echo "- Restoran 2 : {$resto2User->name} (Resto ID: {$resto2User->restaurant->id})" . PHP_EOL;
echo "- Admin      : {$adminUser->name}" . PHP_EOL . PHP_EOL;

// ─── 2. Setup: Buat PO CONFIRMED untuk Pengujian Terisolasi ─────────────────
echo "--- SETUP: MEMBUAT PURCHASE ORDER UJI (STATUS: CONFIRMED) ---" . PHP_EOL;

$prod = SupplierProduct::where('supplier_id', $supplierUser->supplier->id)
    ->where('physical_stock', '>=', 20)
    ->first();

if (!$prod) {
    echo "[FATAL] Tidak ada produk dengan stok memadai untuk uji pengiriman." . PHP_EOL;
    exit(1);
}

$initialPhysical = (float)$prod->physical_stock;
$initialReserved = (float)$prod->reserved_stock;
$orderedQty = 6.0;

echo "Target Produk: ID={$prod->id}, physical={$initialPhysical}, reserved={$initialReserved}" . PHP_EOL;

// Buat PO dari Resto 1
$poRes = testApi('POST', '/api/purchase-orders', $resto1User, [
    'expected_delivery_date' => now()->addDays(2)->toDateString(),
    'status' => 'SUBMITTED',
    'notes' => 'PO Uji Validasi Step 6 Shipment',
    'items' => [
        [
            'supplier_product_id' => $prod->id,
            'ordered_quantity' => $orderedQty,
            'item_notes' => 'Grade A Uji',
        ],
    ],
]);

assertTest($poRes['status'] === 201, 'Resto 1 membuat PO berstatus SUBMITTED (201)');
$testPO = $poRes['data']['data'];
$testPOId = $testPO['id'];
$poItemId = $testPO['items'][0]['id'];

// Supplier 1 konfirmasi PO
$confirmRes = testApi('POST', "/api/purchase-orders/{$testPOId}/confirm", $supplierUser, [
    'notes' => 'Dikonfirmasi untuk pengujian pengiriman Step 6',
]);
assertTest($confirmRes['status'] === 200, 'Supplier 1 mengonfirmasi PO menjadi CONFIRMED (200)');

$prodAfterConfirm = $prod->fresh();
$reservedAfterConfirm = (float)$prodAfterConfirm->reserved_stock;
assertTest(
    abs($reservedAfterConfirm - ($initialReserved + $orderedQty)) < 0.01,
    "Stok dialokasikan (reserved_stock bertambah {$orderedQty} unit: {$initialReserved} -> {$reservedAfterConfirm})"
);

// ─── 3. Uji Hak Akses & Isolasi Multi-Tenant ────────────────────────────────
echo PHP_EOL . "--- 1. UJI HAK AKSES & ISOLASI MULTI-TENANT ---" . PHP_EOL;

// Restoran mencoba membuat shipment
$restoCreate = testApi('POST', '/api/shipments', $resto1User, [
    'purchase_order_id' => $testPOId,
    'shipping_date' => now()->toDateString(),
    'courier_name' => 'Armada Sendiri',
    'items' => [['purchase_order_item_id' => $poItemId, 'shipped_quantity' => 2.0]],
]);
assertTest($restoCreate['status'] === 403, 'Restoran DITOLAK membuat shipment (403 Forbidden)');

// Supplier 2 mencoba membuat shipment untuk PO milik Supplier 1
$crossCreate = testApi('POST', '/api/shipments', $otherSupplierUser, [
    'purchase_order_id' => $testPOId,
    'shipping_date' => now()->toDateString(),
    'courier_name' => 'Armada Gelap',
    'items' => [['purchase_order_item_id' => $poItemId, 'shipped_quantity' => 2.0]],
]);
assertTest($crossCreate['status'] === 403, 'Supplier 2 DITOLAK membuat shipment untuk PO Supplier 1 (403 Forbidden)');

// Restoran mencoba akses ready-orders
$restoReady = testApi('GET', '/api/shipments/ready-orders', $resto1User);
assertTest($restoReady['status'] === 403, 'Restoran DITOLAK mengakses ready-orders (403 Forbidden)');

// ─── 4. Pengiriman Sebagian (Partial Shipment 1) - PREPARING ────────────────
echo PHP_EOL . "--- 2. PENGIRIMAN SEBAGIAN (PARTIAL SHIPMENT) DENGAN STATUS PREPARING ---" . PHP_EOL;

$partial1Qty = 2.0;
$ship1Res = testApi('POST', '/api/shipments', $supplierUser, [
    'purchase_order_id' => $testPOId,
    'shipping_date' => now()->toDateString(),
    'courier_name' => 'Armada CV Wiragati',
    'vehicle_number' => 'B 1234 WGU',
    'driver_name' => 'Pak Joko',
    'tracking_number' => 'TRK-STEP6-001',
    'status' => 'PREPARING',
    'shipping_notes' => 'Pengiriman termin 1 (2 dari 6)',
    'items' => [
        [
            'purchase_order_item_id' => $poItemId,
            'shipped_quantity' => $partial1Qty,
        ],
    ],
]);

assertTest($ship1Res['status'] === 201, 'Supplier 1 berhasil membuat partial shipment 1 status PREPARING (201)');
$shipment1 = $ship1Res['data']['data'];
$shipment1Id = $shipment1['id'];

// Periksa status PO menjadi PROCESSING karena baru sebagian
$poFresh = PurchaseOrder::find($testPOId);
assertTest($poFresh->status === 'PROCESSING', "Status PO beralih menjadi PROCESSING (aktual: {$poFresh->status})");

// Verifikasi stok fisik dan reserved stock TIDAK berkurang saat masih PREPARING
$prodAfterPrep = $prod->fresh();
assertTest(
    abs((float)$prodAfterPrep->physical_stock - $initialPhysical) < 0.001,
    "Stok fisik TIDAK berkurang saat status masih PREPARING (fisik: {$prodAfterPrep->physical_stock})"
);
assertTest(
    abs((float)$prodAfterPrep->reserved_stock - $reservedAfterConfirm) < 0.001,
    "Reserved stock TIDAK berkurang saat status masih PREPARING (reserved: {$prodAfterPrep->reserved_stock})"
);

// ─── 5. Pencegahan Kelebihan Kuantitas ──────────────────────────────────────
echo PHP_EOL . "--- 3. PENCEGAHAN KELEBIHAN KUANTITAS PENGIRIMAN ---" . PHP_EOL;

// Sisa yang belum dikirim = 6.0 - 2.0 = 4.0
// Coba kirim 5.0 (melebihi sisa 4.0)
$excessRes = testApi('POST', '/api/shipments', $supplierUser, [
    'purchase_order_id' => $testPOId,
    'shipping_date' => now()->toDateString(),
    'courier_name' => 'Armada CV Wiragati',
    'items' => [
        [
            'purchase_order_item_id' => $poItemId,
            'shipped_quantity' => 5.0, // melebihi remaining 4.0
        ],
    ],
]);
assertTest($excessRes['status'] === 422, 'Pengiriman melebihi kuantitas sisa pesanan DITOLAK (422 Unprocessable Content)');

// ─── 6. Isolasi Akses Melihat & Mengelola Shipment ─────────────────────────
echo PHP_EOL . "--- 4. ISOLASI DETAIL & PENGELOLAAN SHIPMENT ---" . PHP_EOL;

// Supplier 2 mencoba melihat detail shipment Supplier 1
$sup2View = testApi('GET', "/api/shipments/{$shipment1Id}", $otherSupplierUser);
assertTest($sup2View['status'] === 403, 'Supplier 2 DITOLAK melihat shipment Supplier 1 (403 Forbidden)');

// Restoran 2 mencoba melihat shipment milik Restoran 1
$resto2View = testApi('GET', "/api/shipments/{$shipment1Id}", $resto2User);
assertTest($resto2View['status'] === 403, 'Restoran 2 DITOLAK melihat shipment Restoran 1 (403 Forbidden)');

// Restoran 1 melihat shipment pesanannya sendiri
$resto1View = testApi('GET', "/api/shipments/{$shipment1Id}", $resto1User);
assertTest($resto1View['status'] === 200, 'Restoran 1 BISA melihat shipment pesanannya sendiri (200 OK)');

// Supplier 2 mencoba dispatch shipment Supplier 1
$sup2Dispatch = testApi('POST', "/api/shipments/{$shipment1Id}/dispatch", $otherSupplierUser);
assertTest($sup2Dispatch['status'] === 403, 'Supplier 2 DITOLAK mendispatch shipment Supplier 1 (403 Forbidden)');

// Restoran mencoba dispatch shipment
$restoDispatch = testApi('POST', "/api/shipments/{$shipment1Id}/dispatch", $resto1User);
assertTest($restoDispatch['status'] === 403, 'Restoran DITOLAK mendispatch shipment (403 Forbidden)');

// ─── 7. Transisi Status Tidak Valid ─────────────────────────────────────────
echo PHP_EOL . "--- 5. UJI PENOLAKAN TRANSISI STATUS TIDAK VALID ---" . PHP_EOL;

// Coba langsung arrive saat status masih PREPARING
$invalidArrive = testApi('POST', "/api/shipments/{$shipment1Id}/arrive", $supplierUser);
assertTest($invalidArrive['status'] === 422, 'Arrive pada status PREPARING DITOLAK (422 - harus IN_TRANSIT dahulu)');

// ─── 8. Dispatch: PREPARING -> IN_TRANSIT & Pengurangan Stok Atomik ──────────
echo PHP_EOL . "--- 6. DISPATCH SHIPMENT (PREPARING -> IN_TRANSIT) & VERIFIKASI STOK ---" . PHP_EOL;

$dispatchRes = testApi('POST', "/api/shipments/{$shipment1Id}/dispatch", $supplierUser);
assertTest($dispatchRes['status'] === 200, 'Dispatch berhasil (200 OK)');
assertTest(($dispatchRes['data']['data']['status'] ?? '') === 'IN_TRANSIT', 'Status shipment berubah menjadi IN_TRANSIT');

// Verifikasi pengurangan stok: fisik dan reserved HARUS berkurang tepat 2 unit
$prodAfterDispatch = $prod->fresh();
$expectedPhys = $initialPhysical - $partial1Qty;
$expectedRes = $reservedAfterConfirm - $partial1Qty;

assertTest(
    abs((float)$prodAfterDispatch->physical_stock - $expectedPhys) < 0.01,
    "physical_stock berkurang tepat {$partial1Qty} unit ({$initialPhysical} -> {$prodAfterDispatch->physical_stock})"
);
assertTest(
    abs((float)$prodAfterDispatch->reserved_stock - $expectedRes) < 0.01,
    "reserved_stock berkurang tepat {$partial1Qty} unit ({$reservedAfterConfirm} -> {$prodAfterDispatch->reserved_stock})"
);

// Verifikasi tercatat di InventoryLog
$invLog = InventoryLog::where('supplier_product_id', $prod->id)
    ->where('reference_number', $shipment1['shipment_number'])
    ->where('transaction_type', 'SHIPMENT_OUT')
    ->first();
assertTest($invLog !== null, "InventoryLog SHIPMENT_OUT tercatat dengan nomor referensi {$shipment1['shipment_number']}");

// ─── 9. Pencegahan Dispatch Ulang (Tidak Ada Pengurangan Ganda) ─────────────
echo PHP_EOL . "--- 7. PENCEGAHAN DISPATCH GANDA ---" . PHP_EOL;

$dispatchAgain = testApi('POST', "/api/shipments/{$shipment1Id}/dispatch", $supplierUser);
assertTest($dispatchAgain['status'] === 422, 'Dispatch ulang shipment IN_TRANSIT DITOLAK (422)');

$prodCheckNoDup = $prod->fresh();
assertTest(
    abs((float)$prodCheckNoDup->physical_stock - $expectedPhys) < 0.001,
    'Stok fisik TIDAK berkurang ganda akibat request dispatch berulang'
);

// ─── 10. Arrive: IN_TRANSIT -> ARRIVED (Tidak Mengurangi Stok Lagi) ──────────
echo PHP_EOL . "--- 8. ARRIVE SHIPMENT (IN_TRANSIT -> ARRIVED) TANPA PENGURANGAN STOK ---" . PHP_EOL;

$arriveRes = testApi('POST', "/api/shipments/{$shipment1Id}/arrive", $supplierUser);
assertTest($arriveRes['status'] === 200, 'Tandai tiba di lokasi (ARRIVED) berhasil (200 OK)');
assertTest(($arriveRes['data']['data']['status'] ?? '') === 'ARRIVED', 'Status shipment berubah menjadi ARRIVED');

// Pastikan stok fisik TIDAK berkurang saat ARRIVED
$prodAfterArrive = $prod->fresh();
assertTest(
    abs((float)$prodAfterArrive->physical_stock - $expectedPhys) < 0.001,
    'Stok fisik TIDAK berkurang saat status menjadi ARRIVED'
);
assertTest(
    abs((float)$prodAfterArrive->reserved_stock - $expectedRes) < 0.001,
    'Reserved stock TIDAK berkurang saat status menjadi ARRIVED'
);

// Pencegahan arrive ulang
$arriveAgain = testApi('POST', "/api/shipments/{$shipment1Id}/arrive", $supplierUser);
assertTest($arriveAgain['status'] === 422, 'Arrive ulang pada shipment ARRIVED DITOLAK (422)');

// Pastikan PO status TIDAK menjadi RECEIVED (tetap PROCESSING karena baru kirim 2 dari 6)
$poAfterArrive = PurchaseOrder::find($testPOId);
assertTest(
    $poAfterArrive->status !== 'RECEIVED',
    "Status PO BUKAN RECEIVED (status saat ini: {$poAfterArrive->status}, RECEIVED hanya oleh Goods Receipt restoran)"
);

// ─── 11. Partial Shipment 2 untuk Menyelesaikan Sisa PO ─────────────────────
echo PHP_EOL . "--- 9. SHIPMENT KEDUA UNTUK MENYELESAIKAN SISA KUANTITAS (STATUS SHIPPED) ---" . PHP_EOL;

$partial2Qty = 4.0; // Sisa tepat 4.0
$ship2Res = testApi('POST', '/api/shipments', $supplierUser, [
    'purchase_order_id' => $testPOId,
    'shipping_date' => now()->toDateString(),
    'courier_name' => 'Armada CV Wiragati Termin 2',
    'status' => 'IN_TRANSIT', // langsung IN_TRANSIT
    'items' => [
        [
            'purchase_order_item_id' => $poItemId,
            'shipped_quantity' => $partial2Qty,
        ],
    ],
]);

assertTest($ship2Res['status'] === 201, 'Shipment 2 berhasil dibuat langsung IN_TRANSIT (201)');
$shipment2Id = $ship2Res['data']['data']['id'];

// Stok fisik berkurang lagi tepat 4.0
$prodAfterShip2 = $prod->fresh();
assertTest(
    abs((float)$prodAfterShip2->physical_stock - ($initialPhysical - $orderedQty)) < 0.01,
    "Stok fisik total berkurang tepat {$orderedQty} unit"
);

// Karena seluruh kuantitas (2 + 4 = 6) sudah dikirim, status PO harus beralih ke SHIPPED
$poFullShipped = PurchaseOrder::find($testPOId);
assertTest($poFullShipped->status === 'SHIPPED', "Status PO beralih ke SHIPPED setelah semua kuantitas terkirim (aktual: {$poFullShipped->status})");

// Coba buat shipment ketiga setelah kuantitas habis
$ship3Res = testApi('POST', '/api/shipments', $supplierUser, [
    'purchase_order_id' => $testPOId,
    'shipping_date' => now()->toDateString(),
    'courier_name' => 'Armada CV Wiragati Termin 3',
    'items' => [
        [
            'purchase_order_item_id' => $poItemId,
            'shipped_quantity' => 1.0,
        ],
    ],
]);
assertTest($ship3Res['status'] === 422, 'Pembuatan shipment tambahan saat sisa kuantitas 0 DITOLAK (422)');

// ─── 12. Cleanup Data Uji ──────────────────────────────────────────────────
echo PHP_EOL . "--- CLEANUP DATA PENGUJIAN ---" . PHP_EOL;

// Kembalikan stok fisik & reserved_stock produk ke nilai awal
$prod->physical_stock = $initialPhysical;
$prod->reserved_stock = $initialReserved;
$prod->save();

// Hapus shipment uji & itemnya
ShipmentItem::whereIn('shipment_id', [$shipment1Id, $shipment2Id])->delete();
Shipment::whereIn('id', [$shipment1Id, $shipment2Id])->delete();

// Hapus inventory log uji
InventoryLog::where('supplier_product_id', $prod->id)
    ->whereIn('reference_number', [$shipment1['shipment_number'], $ship2Res['data']['data']['shipment_number'] ?? ''])
    ->delete();

// Hapus PO item dan PO uji
PurchaseOrderItem::where('purchase_order_id', $testPOId)->delete();
PurchaseOrder::where('id', $testPOId)->delete();

echo "  [OK] Data uji dibersihkan dan stok produk dipulihkan ke: physical={$initialPhysical}, reserved={$initialReserved}" . PHP_EOL;

// ─── Ringkasan Hasil ───────────────────────────────────────────────────────
echo PHP_EOL . "=== RINGKASAN HASIL VALIDASI AKHIR STEP 6 ===" . PHP_EOL;
echo "  TOTAL PASS : {$pass}" . PHP_EOL;
echo "  TOTAL FAIL : {$fail}" . PHP_EOL;

if ($fail === 0) {
    echo PHP_EOL . ">> SEMUA VALIDASI AKHIR STEP 6 SHIPMENT BERHASIL 100% LULUS! <<" . PHP_EOL;
    exit(0);
} else {
    echo PHP_EOL . ">> DITEMUKAN {$fail} KEGAGALAN DALAM VALIDASI. <<" . PHP_EOL;
    exit(1);
}

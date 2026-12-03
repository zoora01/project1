<?php

require __DIR__ . '/../vendor/autoload.php';
$app = require_once __DIR__ . '/../bootstrap/app.php';
$kernel = $app->make(Illuminate\Contracts\Console\Kernel::class);
$kernel->bootstrap();

use App\Models\GoodsReceipt;
use App\Models\GoodsReceiptItem;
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

echo "=== START VALIDASI STEP 7: PENERIMAAN BARANG (GOODS RECEIPT) ===" . PHP_EOL . PHP_EOL;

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

$otherSupplier = Supplier::where('id', '!=', $supplierUser->supplier->id)->first();
$otherSupplierUser = $otherSupplier?->user;

echo "Akun Pengujian:" . PHP_EOL;
echo "- Restoran 1 : {$resto1User->name} (Resto ID: {$resto1User->restaurant->id})" . PHP_EOL;
echo "- Restoran 2 : {$resto2User->name} (Resto ID: {$resto2User->restaurant->id})" . PHP_EOL;
echo "- Supplier 1 : {$supplierUser->name} (Supplier ID: {$supplierUser->supplier->id})" . PHP_EOL;
echo "- Supplier 2 : " . ($otherSupplierUser ? "{$otherSupplierUser->name} (Supplier ID: {$otherSupplier->id})" : "None") . PHP_EOL;
echo "- Admin      : {$adminUser->name}" . PHP_EOL . PHP_EOL;

// ─── 2. Setup: Buat PO dan Shipment Parsial 1 & 2 ───────────────────────────
echo "--- SETUP: MEMBUAT PO & PENGIRIMAN PARSIAL UNTUK PENGUJIAN ---" . PHP_EOL;

$prod = SupplierProduct::where('supplier_id', $supplierUser->supplier->id)
    ->where('physical_stock', '>=', 30)
    ->first();

$initialPhysical = (float)$prod->physical_stock;
$initialReserved = (float)$prod->reserved_stock;
$totalOrderedQty = 10.0;

// Resto 1 membuat PO dengan kuantitas 10 unit
$poRes = testApi('POST', '/api/purchase-orders', $resto1User, [
    'expected_delivery_date' => now()->addDays(2)->toDateString(),
    'status' => 'SUBMITTED',
    'notes' => 'PO Uji Validasi Step 7 Goods Receipt',
    'items' => [
        [
            'supplier_product_id' => $prod->id,
            'ordered_quantity' => $totalOrderedQty,
            'item_notes' => 'Komoditas Pilihan',
        ],
    ],
]);
assertTest($poRes['status'] === 201, 'Restoran 1 membuat PO (201)');
$testPO = $poRes['data']['data'];
$testPOId = $testPO['id'];
$poItemId = $testPO['items'][0]['id'];

// Supplier 1 konfirmasi PO
$confirmRes = testApi('POST', "/api/purchase-orders/{$testPOId}/confirm", $supplierUser, [
    'notes' => 'PO Dikonfirmasi untuk Step 7 test',
]);
assertTest($confirmRes['status'] === 200, 'Supplier 1 konfirmasi PO (200)');

// Buat Shipment 1 (Parsial 4 unit, status PREPARING -> dispatch IN_TRANSIT -> arrive ARRIVED)
$ship1Qty = 4.0;
$ship1Res = testApi('POST', '/api/shipments', $supplierUser, [
    'purchase_order_id' => $testPOId,
    'shipping_date' => now()->toDateString(),
    'courier_name' => 'Armada CV Wiragati Termin 1',
    'vehicle_number' => 'B 1111 WGU',
    'driver_name' => 'Pak Budi',
    'tracking_number' => 'TRK-GR-001',
    'status' => 'PREPARING',
    'items' => [['purchase_order_item_id' => $poItemId, 'shipped_quantity' => $ship1Qty]],
]);
assertTest($ship1Res['status'] === 201, 'Shipment 1 dibuat dengan status PREPARING (201)');
$shp1 = $ship1Res['data']['data'];
$shp1Id = $shp1['id'];

// Buat Shipment 2 (Sisa 6 unit, status PREPARING untuk uji shipment belum tiba)
$ship2Qty = 6.0;
$ship2Res = testApi('POST', '/api/shipments', $supplierUser, [
    'purchase_order_id' => $testPOId,
    'shipping_date' => now()->toDateString(),
    'courier_name' => 'Armada CV Wiragati Termin 2',
    'status' => 'PREPARING',
    'items' => [['purchase_order_item_id' => $poItemId, 'shipped_quantity' => $ship2Qty]],
]);
assertTest($ship2Res['status'] === 201, 'Shipment 2 dibuat dengan status PREPARING (201)');
$shp2 = $ship2Res['data']['data'];
$shp2Id = $shp2['id'];

// ─── 3. Uji Validasi: Shipment Belum ARRIVED Ditolak ─────────────────────────
echo PHP_EOL . "--- 1. VALIDASI STATUS SHIPMENT HARUS ARRIVED ---" . PHP_EOL;

// Coba catat penerimaan untuk Shipment 1 saat status masih PREPARING
$prepReceipt = testApi('POST', '/api/goods-receipts', $resto1User, [
    'shipment_id' => $shp1Id,
    'received_date' => now()->toDateTimeString(),
    'items' => [
        [
            'purchase_order_item_id' => $poItemId,
            'received_good_qty' => 4.0,
            'received_damaged_qty' => 0,
            'received_missing_qty' => 0,
        ],
    ],
]);
assertTest($prepReceipt['status'] === 422, 'Penerimaan pada shipment PREPARING DITOLAK (422)');

// Dispatch Shipment 1 (PREPARING -> IN_TRANSIT)
testApi('POST', "/api/shipments/{$shp1Id}/dispatch", $supplierUser);

// Coba catat penerimaan saat status masih IN_TRANSIT
$inTransitReceipt = testApi('POST', '/api/goods-receipts', $resto1User, [
    'shipment_id' => $shp1Id,
    'received_date' => now()->toDateTimeString(),
    'items' => [
        [
            'purchase_order_item_id' => $poItemId,
            'received_good_qty' => 4.0,
            'received_damaged_qty' => 0,
            'received_missing_qty' => 0,
        ],
    ],
]);
assertTest($inTransitReceipt['status'] === 422, 'Penerimaan pada shipment IN_TRANSIT DITOLAK (422)');

// Tandai tiba Shipment 1 (IN_TRANSIT -> ARRIVED)
testApi('POST', "/api/shipments/{$shp1Id}/arrive", $supplierUser);
assertTest(Shipment::find($shp1Id)->status === 'ARRIVED', 'Shipment 1 sekarang berstatus ARRIVED');

// ─── 4. Uji Tenant Isolation & Otorisasi Role ───────────────────────────────
echo PHP_EOL . "--- 2. UJI TENANT ISOLASI & OTORISASI ROLE ---" . PHP_EOL;

// Supplier mencoba membuat Goods Receipt untuk restoran
$supCreateGr = testApi('POST', '/api/goods-receipts', $supplierUser, [
    'shipment_id' => $shp1Id,
    'received_date' => now()->toDateTimeString(),
    'items' => [['purchase_order_item_id' => $poItemId, 'received_good_qty' => 4.0]],
]);
assertTest($supCreateGr['status'] === 403, 'Supplier DITOLAK membuat Goods Receipt (403 Forbidden)');

// Restoran 2 mencoba mencatat penerimaan atas shipment milik Restoran 1
$resto2CreateGr = testApi('POST', '/api/goods-receipts', $resto2User, [
    'shipment_id' => $shp1Id,
    'received_date' => now()->toDateTimeString(),
    'items' => [['purchase_order_item_id' => $poItemId, 'received_good_qty' => 4.0]],
]);
assertTest($resto2CreateGr['status'] === 403, 'Restoran 2 DITOLAK mencatat penerimaan shipment Restoran 1 (403 Forbidden)');

// ─── 5. Uji Validasi Kuantitas Konsisten ─────────────────────────────────────
echo PHP_EOL . "--- 3. UJI VALIDASI KUANTITAS (BAIK + RUSAK + KURANG == SHIPPED) ---" . PHP_EOL;

// Shipped qty = 4.0. Coba kirim total = 5.0 (melebihi yang dikirim)
$invalidSumOver = testApi('POST', '/api/goods-receipts', $resto1User, [
    'shipment_id' => $shp1Id,
    'received_date' => now()->toDateTimeString(),
    'items' => [
        [
            'purchase_order_item_id' => $poItemId,
            'received_good_qty' => 3.0,
            'received_damaged_qty' => 1.0,
            'received_missing_qty' => 1.0, // total 5.0 != 4.0
        ],
    ],
]);
assertTest($invalidSumOver['status'] === 422, 'Total kuantitas melebihi yang dikirim DITOLAK (422)');

// Coba kirim total = 3.0 (kurang dari yang dikirim dan tidak mengisi missing_qty)
$invalidSumUnder = testApi('POST', '/api/goods-receipts', $resto1User, [
    'shipment_id' => $shp1Id,
    'received_date' => now()->toDateTimeString(),
    'items' => [
        [
            'purchase_order_item_id' => $poItemId,
            'received_good_qty' => 3.0,
            'received_damaged_qty' => 0.0,
            'received_missing_qty' => 0.0, // total 3.0 != 4.0
        ],
    ],
]);
assertTest($invalidSumUnder['status'] === 422, 'Total kuantitas kurang dari yang dikirim tanpa mengisi missing_qty DITOLAK (422)');

// Coba nilai negatif
$invalidNegative = testApi('POST', '/api/goods-receipts', $resto1User, [
    'shipment_id' => $shp1Id,
    'received_date' => now()->toDateTimeString(),
    'items' => [
        [
            'purchase_order_item_id' => $poItemId,
            'received_good_qty' => 5.0,
            'received_damaged_qty' => -1.0,
            'received_missing_qty' => 0.0,
        ],
    ],
]);
assertTest($invalidNegative['status'] === 422, 'Kuantitas negatif DITOLAK (422)');

// ─── 6. Penerimaan Berhasil untuk Shipment 1 (Ada Barang Rusak & Kurang) ────
echo PHP_EOL . "--- 4. PENERIMAAN BERHASIL SHIPMENT 1 (CAMPURAN BAIK, RUSAK, KURANG) ---" . PHP_EOL;

// Catat stok saat ini sebelum Goods Receipt
$prodBeforeGr = $prod->fresh();
$physBeforeGr = (float)$prodBeforeGr->physical_stock;
$resBeforeGr  = (float)$prodBeforeGr->reserved_stock;

// Kirim rincian: Dikirim = 4.0 (Baik: 2.0, Rusak: 1.0, Kurang: 1.0)
$validGr1 = testApi('POST', '/api/goods-receipts', $resto1User, [
    'shipment_id' => $shp1Id,
    'received_date' => now()->toDateTimeString(),
    'general_notes' => 'Catatan: 1 kg rusak memar, 1 kg susut/hilang dalam perjalanan armada.',
    'items' => [
        [
            'purchase_order_item_id' => $poItemId,
            'received_good_qty' => 2.0,
            'received_damaged_qty' => 1.0,
            'received_missing_qty' => 1.0,
            'damage_reason' => 'Kulit buah memar dan bonyok di bagian dasar peti',
        ],
    ],
]);

assertTest($validGr1['status'] === 201, 'Penerimaan Shipment 1 berhasil dicatat (201 Created)');
$gr1 = $validGr1['data']['data'];
$gr1Id = $gr1['id'];

assertTest($gr1['overall_condition'] === 'ISSUES_FOUND', "overall_condition diset ke ISSUES_FOUND karena ada rusak/kurang (aktual: {$gr1['overall_condition']})");

$unitPrice = (float)$prod->unit_price;
$expectedPayable1 = round(2.0 * $unitPrice, 2); // Hanya bayar yang BAIK (2.0)
assertTest(
    abs((float)$gr1['final_payable_amount'] - $expectedPayable1) < 0.01,
    "final_payable_amount dihitung hanya dari barang BAIK (2.0 x {$unitPrice} = {$expectedPayable1}, aktual: {$gr1['final_payable_amount']})"
);

// PENTING: Pastikan stok supplier TIDAK berkurang lagi pada Goods Receipt
$prodAfterGr = $prod->fresh();
assertTest(
    abs((float)$prodAfterGr->physical_stock - $physBeforeGr) < 0.001,
    "Stok fisik supplier TIDAK berkurang saat Goods Receipt dicatat ({$physBeforeGr} == {$prodAfterGr->physical_stock})"
);
assertTest(
    abs((float)$prodAfterGr->reserved_stock - $resBeforeGr) < 0.001,
    "Reserved stock supplier TIDAK berkurang saat Goods Receipt dicatat ({$resBeforeGr} == {$prodAfterGr->reserved_stock})"
);

// ─── 7. Pencegahan Penerimaan Ganda ─────────────────────────────────────────
echo PHP_EOL . "--- 5. PENCEGAHAN PENERIMAAN GANDA UNTUK SHIPMENT YANG SAMA ---" . PHP_EOL;

$dupReceipt = testApi('POST', '/api/goods-receipts', $resto1User, [
    'shipment_id' => $shp1Id,
    'received_date' => now()->toDateTimeString(),
    'items' => [
        [
            'purchase_order_item_id' => $poItemId,
            'received_good_qty' => 4.0,
            'received_damaged_qty' => 0,
            'received_missing_qty' => 0,
        ],
    ],
]);
assertTest($dupReceipt['status'] === 422, 'Penerimaan ganda untuk shipment yang sama DITOLAK (422)');

// ─── 8. Isolasi Pembacaan Detail Goods Receipt ──────────────────────────────
echo PHP_EOL . "--- 6. ISOLASI DETAIL GOOD RECEIPT ---" . PHP_EOL;

// Restoran 1 bisa melihat detail Goods Receipt miliknya
$resto1ViewGr = testApi('GET', "/api/goods-receipts/{$gr1Id}", $resto1User);
assertTest($resto1ViewGr['status'] === 200, 'Restoran 1 BISA melihat Goods Receipt miliknya (200 OK)');

// Supplier 1 bisa melihat detail Goods Receipt dari pesanan miliknya
$sup1ViewGr = testApi('GET', "/api/goods-receipts/{$gr1Id}", $supplierUser);
assertTest($sup1ViewGr['status'] === 200, 'Supplier 1 BISA melihat Goods Receipt pesanannya (200 OK)');

// Restoran 2 TIDAK BISA melihat Goods Receipt Restoran 1
$resto2ViewGr = testApi('GET', "/api/goods-receipts/{$gr1Id}", $resto2User);
assertTest($resto2ViewGr['status'] === 403, 'Restoran 2 DITOLAK melihat Goods Receipt Restoran 1 (403 Forbidden)');

// Supplier 2 TIDAK BISA melihat Goods Receipt Supplier 1
if ($otherSupplierUser) {
    $sup2ViewGr = testApi('GET', "/api/goods-receipts/{$gr1Id}", $otherSupplierUser);
    assertTest($sup2ViewGr['status'] === 403, 'Supplier 2 DITOLAK melihat Goods Receipt Supplier 1 (403 Forbidden)');
}

// ─── 9. Uji Status PO Belum Beralih ke RECEIVED (Karena Masih Ada Shipment Belum Tiba)
echo PHP_EOL . "--- 7. STATUS PO TIDAK BOLEH RECEIVED TERLALU DINI ---" . PHP_EOL;

$poCheckPartial = PurchaseOrder::find($testPOId);
assertTest(
    $poCheckPartial->status !== 'RECEIVED',
    "Status PO BUKAN RECEIVED karena masih ada Shipment 2 yang belum tiba/diterima (aktual: {$poCheckPartial->status})"
);

// ─── 10. Selesaikan Shipment 2 & Goods Receipt 2 untuk Rekonsiliasi Penuh ─────
echo PHP_EOL . "--- 8. SELESAIKAN SHIPMENT 2 & REKONSILIASI PENUH STATUS PO ---" . PHP_EOL;

// Dispatch & Arrive Shipment 2 (6 unit)
testApi('POST', "/api/shipments/{$shp2Id}/dispatch", $supplierUser);
testApi('POST', "/api/shipments/{$shp2Id}/arrive", $supplierUser);

// Cek pending shipments untuk Resto 1: Shipment 2 harus muncul dalam daftar
$pendingResp = testApi('GET', '/api/goods-receipts/pending-shipments', $resto1User);
assertTest($pendingResp['status'] === 200, 'GET /goods-receipts/pending-shipments mengembalikan 200');
$foundPending = false;
foreach ($pendingResp['data']['data'] ?? [] as $ps) {
    if ($ps['id'] === $shp2Id) $foundPending = true;
}
assertTest($foundPending, 'Shipment 2 yang baru tiba muncul di daftar pending-shipments');

// Restoran 1 mencatat Goods Receipt untuk Shipment 2 (Kondisi 100% BAIK)
$validGr2 = testApi('POST', '/api/goods-receipts', $resto1User, [
    'shipment_id' => $shp2Id,
    'received_date' => now()->toDateTimeString(),
    'general_notes' => 'Termin 2 tiba utuh dan segar.',
    'items' => [
        [
            'purchase_order_item_id' => $poItemId,
            'received_good_qty' => 6.0,
            'received_damaged_qty' => 0.0,
            'received_missing_qty' => 0.0,
        ],
    ],
]);
assertTest($validGr2['status'] === 201, 'Penerimaan Shipment 2 berhasil dicatat (201)');
$gr2 = $validGr2['data']['data'];
$gr2Id = $gr2['id'];
assertTest($gr2['overall_condition'] === 'GOOD', "overall_condition shipment 2 adalah GOOD (aktual: {$gr2['overall_condition']})");

// Karena seluruh shipment (Shipment 1 & 2) sudah tiba dan sudah diterima melalui Goods Receipt,
// status PO sekarang HARUS beralih menjadi RECEIVED!
$poReconciled = PurchaseOrder::find($testPOId);
assertTest(
    $poReconciled->status === 'RECEIVED',
    "Status PO beralih menjadi RECEIVED setelah semua pengiriman berhasil direkonsiliasi (aktual: {$poReconciled->status})"
);

// ─── 11. Cleanup Data Uji ──────────────────────────────────────────────────
echo PHP_EOL . "--- CLEANUP DATA UJI ---" . PHP_EOL;

// Hapus GoodsReceipt Items & GoodsReceipt
GoodsReceiptItem::whereIn('goods_receipt_id', [$gr1Id, $gr2Id])->delete();
GoodsReceipt::whereIn('id', [$gr1Id, $gr2Id])->delete();

// Hapus Shipment Items & Shipments
ShipmentItem::whereIn('shipment_id', [$shp1Id, $shp2Id])->delete();
Shipment::whereIn('id', [$shp1Id, $shp2Id])->delete();

// Hapus PO Items & PO
PurchaseOrderItem::where('purchase_order_id', $testPOId)->delete();
PurchaseOrder::where('id', $testPOId)->delete();

// Kembalikan stok produk ke nilai semula
$prod->physical_stock = $initialPhysical;
$prod->reserved_stock = $initialReserved;
$prod->save();

// Hapus log inventory uji
InventoryLog::where('supplier_product_id', $prod->id)
    ->whereIn('reference_number', [$shp1['shipment_number'], $shp2['shipment_number']])
    ->delete();

echo "  [OK] Seluruh data uji Step 7 dibersihkan dan stok dipulihkan ke: physical={$initialPhysical}, reserved={$initialReserved}" . PHP_EOL;

// ─── Ringkasan Hasil ───────────────────────────────────────────────────────
echo PHP_EOL . "=== RINGKASAN HASIL VALIDASI STEP 7 ===" . PHP_EOL;
echo "  TOTAL PASS : {$pass}" . PHP_EOL;
echo "  TOTAL FAIL : {$fail}" . PHP_EOL;

if ($fail === 0) {
    echo PHP_EOL . ">> SEMUA VALIDASI STEP 7 GOODS RECEIPT BERHASIL 100% LULUS! <<" . PHP_EOL;
    exit(0);
} else {
    echo PHP_EOL . ">> DITEMUKAN {$fail} KEGAGALAN DALAM VALIDASI STEP 7. <<" . PHP_EOL;
    exit(1);
}

<?php

require __DIR__ . '/../vendor/autoload.php';
$app = require_once __DIR__ . '/../bootstrap/app.php';
$kernel = $app->make(Illuminate\Contracts\Console\Kernel::class);
$kernel->bootstrap();

use App\Models\GoodsReceipt;
use App\Models\GoodsReceiptItem;
use App\Models\InventoryLog;
use App\Models\Payment;
use App\Models\PaymentProof;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use App\Models\Shipment;
use App\Models\ShipmentItem;
use App\Models\Supplier;
use App\Models\SupplierProduct;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Request;

echo "=== START VALIDASI STEP 8: MANAJEMEN PEMBAYARAN (PAYMENT) ===" . PHP_EOL . PHP_EOL;

function testApi(string $method, string $uri, ?User $user = null, array $data = [], array $files = []) {
    if ($user) {
        \Laravel\Sanctum\Sanctum::actingAs($user);
    } else {
        auth()->forgetGuards();
    }
    $request = Request::create($uri, $method, $data, [], $files);
    $request->headers->set('Accept', 'application/json');

    $response = app()->handle($request);
    $status = $response->getStatusCode();
    $content = json_decode($response->getContent(), true);
    return ['status' => $status, 'data' => $content, 'response' => $response];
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

// ─── 1. Load Accounts ───────────────────────────────────────────────────────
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

// ─── 2. Setup: Siklus Lengkap PO -> Shipment -> Goods Receipt ───────────────
echo "--- SETUP: MEMBUAT PO, SHIPMENT & GOODS RECEIPT UNTUK TAGIHAN BERSIH ---" . PHP_EOL;

$prod = SupplierProduct::where('supplier_id', $supplierUser->supplier->id)
    ->where('physical_stock', '>=', 20)
    ->first();

$initialPhysical = (float)$prod->physical_stock;
$initialReserved = (float)$prod->reserved_stock;
$unitPrice = (float)$prod->unit_price;

// Pesan 5 kg
$orderQty = 5.0;
$poRes = testApi('POST', '/api/purchase-orders', $resto1User, [
    'expected_delivery_date' => now()->addDays(2)->toDateString(),
    'status' => 'SUBMITTED',
    'notes' => 'PO Uji Validasi Step 8 Payment',
    'items' => [
        [
            'supplier_product_id' => $prod->id,
            'ordered_quantity' => $orderQty,
        ],
    ],
]);
assertTest($poRes['status'] === 201, 'PO uji dibuat (201)');
$testPOId = $poRes['data']['data']['id'];
$poItemId = $poRes['data']['data']['items'][0]['id'];

// Supplier 1 konfirmasi PO
testApi('POST', "/api/purchase-orders/{$testPOId}/confirm", $supplierUser);

// Supplier 1 buat shipment dan dispatch (IN_TRANSIT -> ARRIVED)
$shipRes = testApi('POST', '/api/shipments', $supplierUser, [
    'purchase_order_id' => $testPOId,
    'shipping_date' => now()->toDateString(),
    'courier_name' => 'Armada CV Wiragati',
    'status' => 'IN_TRANSIT',
    'items' => [['purchase_order_item_id' => $poItemId, 'shipped_quantity' => $orderQty]],
]);
$shpId = $shipRes['data']['data']['id'];
testApi('POST', "/api/shipments/{$shpId}/arrive", $supplierUser);

// Resto 1 menerima barang via Goods Receipt:
// Dari 5 kg: 4 kg BAIK, 1 kg RUSAK (sehingga yang ditagihkan HANYA 4 kg!)
$goodQty = 4.0;
$damagedQty = 1.0;
$expectedPayable = round($goodQty * $unitPrice, 2);

$grRes = testApi('POST', '/api/goods-receipts', $resto1User, [
    'shipment_id' => $shpId,
    'received_date' => now()->toDateTimeString(),
    'general_notes' => 'Penerimaan Step 8: 4 kg baik, 1 kg rusak',
    'items' => [
        [
            'purchase_order_item_id' => $poItemId,
            'received_good_qty' => $goodQty,
            'received_damaged_qty' => $damagedQty,
            'received_missing_qty' => 0,
            'damage_reason' => '1 kg rusak',
        ],
    ],
]);
assertTest($grRes['status'] === 201, 'Goods Receipt dibuat dengan rekonsiliasi nilai tagihan bersih (201)');
$grData = $grRes['data']['data'];
$grId = $grData['id'];
assertTest(
    abs((float)$grData['final_payable_amount'] - $expectedPayable) < 0.01,
    "Nilai tagihan Goods Receipt hanya memperhitungkan barang BAIK (Rp {$expectedPayable})"
);

// Rekam stok pasca Goods Receipt (harus tidak berubah selama proses Payment)
$prodAfterGr = $prod->fresh();
$physStockBeforePay = (float)$prodAfterGr->physical_stock;
$resStockBeforePay  = (float)$prodAfterGr->reserved_stock;

// ─── 3. Uji Endpoint Tagihan Tertunda (unpaid-orders) ───────────────────────
echo PHP_EOL . "--- 1. UJI QUERY TAGIHAN TERTUNDA (UNPAID ORDERS) ---" . PHP_EOL;

$unpaidRes = testApi('GET', '/api/payments/unpaid-orders', $resto1User);
assertTest($unpaidRes['status'] === 200, 'GET /payments/unpaid-orders mengembalikan 200 untuk Restoran');

$foundPoInUnpaid = false;
foreach ($unpaidRes['data']['data'] ?? [] as $uo) {
    if ($uo['id'] === $testPOId) {
        $foundPoInUnpaid = true;
        assertTest(
            abs((float)$uo['remaining_payable'] - $expectedPayable) < 0.01,
            "Sisa tagihan dihitung dari Goods Receipt (Rp {$expectedPayable})"
        );
        assertTest(!empty($uo['supplier_bank_name']), 'Data rekening bank supplier disertakan');
        break;
    }
}
assertTest($foundPoInUnpaid, 'PO uji muncul di daftar tagihan tertunda restoran');

// Supplier tidak boleh akses unpaid-orders
$supUnpaid = testApi('GET', '/api/payments/unpaid-orders', $supplierUser);
assertTest($supUnpaid['status'] === 403, 'Supplier DITOLAK mengakses unpaid-orders (403 Forbidden)');

// ─── 4. Uji Multi-Tenant Isolation: Pengajuan Pembayaran ────────────────────
echo PHP_EOL . "--- 2. UJI ISOLASI MULTI-TENANT PADA PENGAJUAN PEMBAYARAN ---" . PHP_EOL;

// Restoran 2 mencoba membayar PO milik Restoran 1
$crossPay = testApi('POST', '/api/payments', $resto2User, [
    'purchase_order_id' => $testPOId,
    'payment_method' => 'BANK_TRANSFER',
    'amount_paid' => $expectedPayable,
    'payment_date' => now()->toDateString(),
]);
assertTest($crossPay['status'] === 403, 'Restoran 2 DITOLAK mengajukan pembayaran untuk PO Restoran 1 (403 Forbidden)');

// Supplier mencoba mengajukan pembayaran untuk restoran
$supPay = testApi('POST', '/api/payments', $supplierUser, [
    'purchase_order_id' => $testPOId,
    'payment_method' => 'BANK_TRANSFER',
    'amount_paid' => $expectedPayable,
    'payment_date' => now()->toDateString(),
]);
assertTest($supPay['status'] === 403, 'Supplier DITOLAK mengajukan pembayaran (403 Forbidden)');

// ─── 5. Uji Validasi Nominal Pembayaran ─────────────────────────────────────
echo PHP_EOL . "--- 3. PENCEGAHAN PEMBAYARAN MELEBIHI SISA TAGIHAN & NON-POSITIF ---" . PHP_EOL;

// Coba bayar nominal melebihi sisa tagihan Goods Receipt
$excessPay = testApi('POST', '/api/payments', $resto1User, [
    'purchase_order_id' => $testPOId,
    'payment_method' => 'BANK_TRANSFER',
    'amount_paid' => $expectedPayable + 50000,
    'payment_date' => now()->toDateString(),
]);
assertTest($excessPay['status'] === 422, 'Pembayaran melebihi sisa tagihan Goods Receipt DITOLAK (422)');

// Coba bayar nominal 0 atau negatif
$zeroPay = testApi('POST', '/api/payments', $resto1User, [
    'purchase_order_id' => $testPOId,
    'payment_method' => 'BANK_TRANSFER',
    'amount_paid' => 0,
    'payment_date' => now()->toDateString(),
]);
assertTest($zeroPay['status'] === 422, 'Pembayaran dengan nominal 0 DITOLAK (422)');

// ─── 6. Pengajuan Pembayaran Parsial 1 dengan Upload Bukti Privat ───────────
echo PHP_EOL . "--- 4. PENGAJUAN PEMBAYARAN DENGAN BUKTI PRIVAT (TERMIN 1) ---" . PHP_EOL;

// Buat dummy file bukti transfer dengan valid binary PNG header
$tempFilePath = tempnam(sys_get_temp_dir(), 'proof_') . '.png';
file_put_contents($tempFilePath, base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='));
$uploadedFile = new UploadedFile(
    $tempFilePath,
    'bukti_transfer_bca.png',
    'image/png',
    null,
    true
);

// Pembayaran parsial termin 1: separuh dari tagihan
$partialPay1 = round($expectedPayable / 2, 2);
$pay1Res = testApi(
    'POST',
    '/api/payments',
    $resto1User,
    [
        'purchase_order_id' => $testPOId,
        'payment_method' => 'BANK_TRANSFER',
        'amount_paid' => $partialPay1,
        'payment_date' => now()->toDateString(),
        'reference_number' => 'TRX-BCA-889911',
        'notes' => 'Pembayaran termin 1 via transfer BCA',
    ],
    ['proof_file' => $uploadedFile]
);

assertTest($pay1Res['status'] === 201, 'Restoran 1 berhasil mengajukan pembayaran (201 Created)');
$pay1Data = $pay1Res['data']['data'];
$pay1Id = $pay1Data['id'];
assertTest($pay1Data['status'] === 'PENDING_VERIFICATION', 'Status awal pembayaran adalah PENDING_VERIFICATION');

// Pastikan stok supplier TIDAK BERUBAH sama sekali
$prodCheck1 = $prod->fresh();
assertTest(
    abs((float)$prodCheck1->physical_stock - $physStockBeforePay) < 0.001 &&
    abs((float)$prodCheck1->reserved_stock - $resStockBeforePay) < 0.001,
    'Stok fisik & reserved supplier TIDAK BERUBAH saat pembayaran diajukan'
);

// ─── 7. Uji Pencegahan Pengajuan Ganda Saat Masih PENDING_VERIFICATION ──────
echo PHP_EOL . "--- 5. PENCEGAHAN PENGAJUAN GANDA (PENDING VERIFICATION CONFLICT) ---" . PHP_EOL;

$dupPay = testApi('POST', '/api/payments', $resto1User, [
    'purchase_order_id' => $testPOId,
    'payment_method' => 'BANK_TRANSFER',
    'amount_paid' => 10000,
    'payment_date' => now()->toDateString(),
]);
assertTest($dupPay['status'] === 422, 'Pengajuan baru saat ada pembayaran PENDING_VERIFICATION DITOLAK (422)');

// ─── 8. Uji Akses Bukti Pembayaran Privat (Download Proof) ───────────────────
echo PHP_EOL . "--- 6. UJI AKSES BUKTI PEMBAYARAN PRIVAT & ISOLASI TENANT ---" . PHP_EOL;

// Restoran pemilik BISA mengunduh bukti
$ownerProof = testApi('GET', "/api/payments/{$pay1Id}/proof", $resto1User);
assertTest($ownerProof['status'] === 200, 'Restoran pemilik BISA mengakses bukti transfer privat (200 OK)');

// Supplier terkait BISA mengunduh bukti untuk verifikasi
$supProof = testApi('GET', "/api/payments/{$pay1Id}/proof", $supplierUser);
assertTest($supProof['status'] === 200, 'Supplier rekanan BISA mengakses bukti transfer privat (200 OK)');

// Restoran 2 DITOLAK mengunduh bukti milik Restoran 1
$resto2Proof = testApi('GET', "/api/payments/{$pay1Id}/proof", $resto2User);
assertTest($resto2Proof['status'] === 403, 'Restoran 2 DITOLAK mengakses bukti transfer Restoran 1 (403 Forbidden)');

// Supplier 2 DITOLAK mengunduh bukti pesanan Supplier 1
if ($otherSupplierUser) {
    $sup2Proof = testApi('GET', "/api/payments/{$pay1Id}/proof", $otherSupplierUser);
    assertTest($sup2Proof['status'] === 403, 'Supplier 2 DITOLAK mengakses bukti transfer Supplier 1 (403 Forbidden)');
}

// ─── 9. Uji Penolakan Pembayaran Oleh Supplier (REJECTED) ────────────────────
echo PHP_EOL . "--- 7. UJI PENOLAKAN PEMBAYARAN DENGAN ALASAN (REJECTED) ---" . PHP_EOL;

// Restoran tidak boleh menolak/menyetujui pembayarannya sendiri
$restoSelfReject = testApi('POST', "/api/payments/{$pay1Id}/reject", $resto1User, [
    'rejection_reason' => 'Mencoba tolak sendiri',
]);
assertTest($restoSelfReject['status'] === 403, 'Restoran DITOLAK melakukan aksi penolakan (403 Forbidden)');

// Supplier 2 tidak boleh menolak pembayaran Supplier 1
if ($otherSupplierUser) {
    $sup2Reject = testApi('POST', "/api/payments/{$pay1Id}/reject", $otherSupplierUser, [
        'rejection_reason' => 'Bukan pesanan saya',
    ]);
    assertTest($sup2Reject['status'] === 403, 'Supplier 2 DITOLAK menolak pembayaran Supplier 1 (403 Forbidden)');
}

// Penolakan tanpa alasan ditolak validasi
$emptyReasonReject = testApi('POST', "/api/payments/{$pay1Id}/reject", $supplierUser, [
    'rejection_reason' => '',
]);
assertTest($emptyReasonReject['status'] === 422, 'Penolakan tanpa alasan DITOLAK (422)');

// Supplier 1 menolak pembayaran dengan alasan sah (misal mutasi bank belum masuk)
$rejectRes = testApi('POST', "/api/payments/{$pay1Id}/reject", $supplierUser, [
    'rejection_reason' => 'Dana belum masuk ke rekening koran BCA per tanggal 17 Oktober.',
]);
assertTest($rejectRes['status'] === 200, 'Supplier 1 berhasil menolak pembayaran dengan alasan sah (200 OK)');
$rejectedData = $rejectRes['data']['data'];
assertTest($rejectedData['status'] === 'REJECTED', 'Status pembayaran beralih menjadi REJECTED');
assertTest(!empty($rejectedData['rejection_reason']), 'Alasan penolakan tersimpan di database');

// Verifikasi ulang pada pembayaran REJECTED harus ditolak
$verifyRejected = testApi('POST', "/api/payments/{$pay1Id}/verify", $supplierUser);
assertTest($verifyRejected['status'] === 422, 'Verifikasi pada pembayaran berstatus REJECTED DITOLAK (422)');

// ─── 10. Pengajuan Ulang & Verifikasi Lunas (PAID -> COMPLETED) ──────────────
echo PHP_EOL . "--- 8. PENGAJUAN ULANG LUNAS & VERIFIKASI PEMBAYARAN (PAID) ---" . PHP_EOL;

// Karena pembayaran termin 1 ditolak, sisa tagihan kembali utuh sebesar expectedPayable
$unpaidCheck = testApi('GET', '/api/payments/unpaid-orders', $resto1User);
$currentRemaining = 0;
foreach ($unpaidCheck['data']['data'] ?? [] as $uo) {
    if ($uo['id'] === $testPOId) $currentRemaining = (float)$uo['remaining_payable'];
}
assertTest(
    abs($currentRemaining - $expectedPayable) < 0.01,
    "Sisa tagihan kembali utuh setelah pembayaran sebelumnya ditolak (Rp {$currentRemaining})"
);

// Restoran 1 mengajukan pembayaran baru lunas sekaligus
$pay2Res = testApi('POST', '/api/payments', $resto1User, [
    'purchase_order_id' => $testPOId,
    'payment_method' => 'BANK_TRANSFER',
    'amount_paid' => $expectedPayable,
    'payment_date' => now()->toDateString(),
    'reference_number' => 'TRX-BCA-998822-FINAL',
    'notes' => 'Pembayaran pelunasan setelah perbaikan bukti transfer',
]);
assertTest($pay2Res['status'] === 201, 'Pengajuan pembayaran baru berhasil diajukan (201)');
$pay2Id = $pay2Res['data']['data']['id'];

// Restoran mencoba memverifikasi pembayarannya sendiri
$restoSelfVerify = testApi('POST', "/api/payments/{$pay2Id}/verify", $resto1User);
assertTest($restoSelfVerify['status'] === 403, 'Restoran DITOLAK memverifikasi pembayaran sendiri (403 Forbidden)');

// Supplier 1 memverifikasi pembayaran
$verifyRes = testApi('POST', "/api/payments/{$pay2Id}/verify", $supplierUser);
assertTest($verifyRes['status'] === 200, 'Supplier 1 berhasil memverifikasi pembayaran lunas (200 OK)');
$verifiedData = $verifyRes['data']['data'];
assertTest($verifiedData['status'] === 'PAID', 'Status pembayaran beralih menjadi PAID');

// Verifikasi ulang pada pembayaran yang sudah PAID ditolak
$verifyAgain = testApi('POST', "/api/payments/{$pay2Id}/verify", $supplierUser);
assertTest($verifyAgain['status'] === 422, 'Verifikasi ganda pada pembayaran PAID DITOLAK (422)');

// Periksa status PO beralih menjadi COMPLETED
$poFresh = PurchaseOrder::find($testPOId);
assertTest($poFresh->status === 'COMPLETED', "Status PO beralih menjadi COMPLETED setelah seluruh tagihan lunas terverifikasi (aktual: {$poFresh->status})");

// Pastikan stok produk supplier TIDAK BERUBAH saat verifikasi pembayaran
$prodAfterVerify = $prod->fresh();
assertTest(
    abs((float)$prodAfterVerify->physical_stock - $physStockBeforePay) < 0.001 &&
    abs((float)$prodAfterVerify->reserved_stock - $resStockBeforePay) < 0.001,
    'Stok supplier DIPASTIKAN TETAP UTUH (tidak ada perubahan stok di tahap pembayaran)'
);

// ─── 11. Cleanup Data Uji ──────────────────────────────────────────────────
echo PHP_EOL . "--- CLEANUP DATA UJI ---" . PHP_EOL;

// Hapus berkas bukti pembayaran di filesystem
$proofs = PaymentProof::whereIn('payment_id', [$pay1Id, $pay2Id])->get();
foreach ($proofs as $p) {
    if (\Illuminate\Support\Facades\Storage::disk('local')->exists($p->file_path)) {
        \Illuminate\Support\Facades\Storage::disk('local')->delete($p->file_path);
    }
}

// Hapus data PaymentProof & Payment
PaymentProof::whereIn('payment_id', [$pay1Id, $pay2Id])->delete();
Payment::whereIn('id', [$pay1Id, $pay2Id])->delete();

// Hapus GoodsReceipt & Items
GoodsReceiptItem::where('goods_receipt_id', $grId)->delete();
GoodsReceipt::where('id', $grId)->delete();

// Hapus Shipment & Items
ShipmentItem::where('shipment_id', $shpId)->delete();
Shipment::where('id', $shpId)->delete();

// Hapus PO & Items
PurchaseOrderItem::where('purchase_order_id', $testPOId)->delete();
PurchaseOrder::where('id', $testPOId)->delete();

// Pulihkan stok produk ke nilai awal
$prod->physical_stock = $initialPhysical;
$prod->reserved_stock = $initialReserved;
$prod->save();

// Hapus inventory log uji
InventoryLog::where('supplier_product_id', $prod->id)
    ->where('reference_number', $shipRes['data']['data']['shipment_number'] ?? '')
    ->delete();

if (file_exists($tempFilePath)) {
    @unlink($tempFilePath);
}

echo "  [OK] Seluruh data uji Step 8 dibersihkan dan stok produk dipulihkan ke: physical={$initialPhysical}, reserved={$initialReserved}" . PHP_EOL;

// ─── Ringkasan Hasil ───────────────────────────────────────────────────────
echo PHP_EOL . "=== RINGKASAN HASIL VALIDASI STEP 8 ===" . PHP_EOL;
echo "  TOTAL PASS : {$pass}" . PHP_EOL;
echo "  TOTAL FAIL : {$fail}" . PHP_EOL;

if ($fail === 0) {
    echo PHP_EOL . ">> SEMUA VALIDASI STEP 8 MANAJEMEN PEMBAYARAN BERHASIL 100% LULUS! <<" . PHP_EOL;
    exit(0);
} else {
    echo PHP_EOL . ">> DITEMUKAN {$fail} KEGAGALAN DALAM VALIDASI STEP 8. <<" . PHP_EOL;
    exit(1);
}

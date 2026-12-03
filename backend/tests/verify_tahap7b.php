<?php
/**
 * SupplyFlow - Script Verifikasi Tahap 7B
 * Pemesanan Lebih Mudah (Restoran) & Konfirmasi Lebih Cepat (Admin) + Auto-Confirm Opsional
 */

require_once __DIR__ . '/../vendor/autoload.php';
$app = require_once __DIR__ . '/../bootstrap/app.php';
$kernel = $app->make(Illuminate\Contracts\Console\Kernel::class);
$kernel->bootstrap();

use App\Http\Controllers\Api\PurchaseOrderController;
use App\Models\InventoryLog;
use App\Models\PurchaseOrder;
use App\Models\Restaurant;
use App\Models\SupplierProduct;
use App\Models\User;
use App\Services\PurchaseOrderService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

echo "========================================================\n";
echo "   VERIFIKASI TAHAP 7B: PEMESANAN & KONFIRMASI CEPAT    \n";
echo "========================================================\n\n";

$passed = 0;
$failed = 0;

function test_result(string $name, bool $ok, string $detail = ''): void {
    global $passed, $failed;
    if ($ok) {
        $passed++;
        echo " [PASS] $name\n";
        if ($detail) echo "        Detail: $detail\n";
    } else {
        $failed++;
        echo " [FAIL] $name\n";
        if ($detail) echo "        Detail: $detail\n";
    }
}

$poService = app(PurchaseOrderService::class);
$poController = app(PurchaseOrderController::class);

$adminUser = User::whereHas('role', fn($q) => $q->where('name', 'ADMIN'))->first();
$restUser = User::whereHas('role', fn($q) => $q->where('name', 'RESTAURANT'))->whereHas('restaurant')->first();

if (!$adminUser || !$restUser || !$restUser->restaurant) {
    die("Admin atau Restaurant user tidak ditemukan.\n");
}

$restaurant = $restUser->restaurant;
$products = SupplierProduct::where('is_active', true)->where('physical_stock', '>=', 20)->take(2)->get();
if ($products->count() < 2) {
    die("Butuh minimal 2 produk aktif dengan stok >= 20 untuk pengujian.\n");
}

$sp1 = $products[0];
$sp2 = $products[1];
$origStock1 = (float)$sp1->physical_stock;
$origPrice1 = (float)$sp1->unit_price;
$origActive2 = (bool)$sp2->is_active;
$origAutoConfirm = (bool)$restaurant->auto_confirm_po;

$createdPoIds = [];

try {
    // ---------------------------------------------------------
    // Tes 1 & 2: Pesan ulang memakai harga terbaru & melewati produk nonaktif
    // ---------------------------------------------------------
    $poReorderSrc = $poService->createOrder([
        'expected_delivery_date' => date('Y-m-d', strtotime('+1 day')),
        'delivery_address' => $restaurant->address ?? 'Jl. Test',
        'status' => 'SUBMITTED',
        'items' => [
            ['supplier_product_id' => $sp1->id, 'ordered_quantity' => 2],
            ['supplier_product_id' => $sp2->id, 'ordered_quantity' => 1],
        ],
    ], $restUser);
    $createdPoIds[] = $poReorderSrc->id;

    // Ubah harga sp1 dan nonaktifkan sp2
    $newPrice1 = $origPrice1 + 5000;
    $sp1->unit_price = $newPrice1;
    $sp1->save();
    $sp2->is_active = false;
    $sp2->save();

    $reorderData = $poService->getReorderItems($poReorderSrc->id, $restUser);
    $usesLatestPrice = count($reorderData['items']) === 1 && (float)$reorderData['items'][0]['unit_price'] === $newPrice1;
    $skipsInactive = ($reorderData['unavailable_count'] ?? 0) === 1;

    test_result(
        "1. Pesan ulang memakai harga katalog terbaru",
        $usesLatestPrice,
        "Harga PO lama: Rp {$origPrice1} -> Harga Reorder: Rp " . ($reorderData['items'][0]['unit_price'] ?? 0)
    );
    test_result(
        "2. Pesan ulang melewati produk nonaktif",
        $skipsInactive,
        "unavailable_count: {$reorderData['unavailable_count']}"
    );

    // Kembalikan harga & status aktif produk
    $sp1->unit_price = $origPrice1;
    $sp1->save();
    $sp2->is_active = $origActive2;
    $sp2->save();

    // ---------------------------------------------------------
    // Tes 3: Setujui cepat memotong stok sesuai qty diminta
    // ---------------------------------------------------------
    $sp1->refresh();
    $stockBeforeQuick = (float)$sp1->physical_stock;
    $quickPo = $poService->quickConfirmOrder($poReorderSrc->id, $adminUser);
    $sp1->refresh();
    $stockAfterQuick = (float)$sp1->physical_stock;
    $logExists = InventoryLog::where('reference_number', $quickPo->po_number)
        ->where('transaction_type', 'ORDER_CONFIRMATION')
        ->exists();

    test_result(
        "3. Setujui cepat memotong stok sesuai qty diminta & catat inventory_logs",
        $quickPo->status === 'CONFIRMED' && ($stockBeforeQuick - $stockAfterQuick) === 2.0 && $logExists,
        "Stok {$stockBeforeQuick} -> {$stockAfterQuick}, status: {$quickPo->status}"
    );

    // ---------------------------------------------------------
    // Tes 4: Klik ganda / konfirmasi ganda tidak memotong stok dua kali
    // ---------------------------------------------------------
    $doubleRejected = false;
    try {
        $poService->quickConfirmOrder($poReorderSrc->id, $adminUser);
    } catch (ValidationException $e) {
        $doubleRejected = true;
    }
    $sp1->refresh();
    test_result(
        "4. Klik ganda / konfirmasi ganda ditolak & tidak memotong stok 2x",
        $doubleRejected && (float)$sp1->physical_stock === $stockAfterQuick,
        "Stok tetap: {$sp1->physical_stock}"
    );

    // ---------------------------------------------------------
    // Tes 5: Pesanan Stok Kurang tidak bisa disetujui cepat
    // ---------------------------------------------------------
    $excessQty = (float)$sp1->available_stock + 50;
    $poShort = $poService->createOrder([
        'expected_delivery_date' => date('Y-m-d', strtotime('+1 day')),
        'delivery_address' => 'Jl. Test',
        'status' => 'SUBMITTED',
        'items' => [['supplier_product_id' => $sp1->id, 'ordered_quantity' => $excessQty]],
    ], $restUser);
    $createdPoIds[] = $poShort->id;

    $shortRejected = false;
    try {
        $poService->quickConfirmOrder($poShort->id, $adminUser);
    } catch (ValidationException $e) {
        $shortRejected = true;
    }
    test_result(
        "5. Pesanan Stok Kurang ditolak pada Setujui Cepat",
        $shortRejected,
        "Diminta {$excessQty}, tersedia {$sp1->available_stock}"
    );

    // ---------------------------------------------------------
    // Tes 6 & 7: Konfirmasi massal berurutan (stok tepat) & lewati yang kurang
    // ---------------------------------------------------------
    // Set stok sp1 sementara ke 10 untuk uji urutan 6 + 6
    $sp1->physical_stock = 10;
    $sp1->reserved_stock = 0;
    $sp1->save();

    $poBulk1 = $poService->createOrder([
        'expected_delivery_date' => date('Y-m-d', strtotime('+1 day')),
        'delivery_address' => 'Jl. Test',
        'status' => 'SUBMITTED',
        'items' => [['supplier_product_id' => $sp1->id, 'ordered_quantity' => 6]],
    ], $restUser);
    $createdPoIds[] = $poBulk1->id;

    $poBulk2 = $poService->createOrder([
        'expected_delivery_date' => date('Y-m-d', strtotime('+1 day')),
        'delivery_address' => 'Jl. Test',
        'status' => 'SUBMITTED',
        'items' => [['supplier_product_id' => $sp1->id, 'ordered_quantity' => 6]],
    ], $restUser);
    $createdPoIds[] = $poBulk2->id;

    $bulkRes = $poService->bulkConfirmOrders([$poBulk2->id, $poBulk1->id], $adminUser);
    $sp1->refresh();
    $poBulk1->refresh();
    $poBulk2->refresh();

    $bulkOrderCorrect = count($bulkRes['confirmed']) === 1
        && $bulkRes['confirmed'][0]['id'] === $poBulk1->id
        && (float)$sp1->physical_stock === 4.0;
    $bulkSkippedReason = count($bulkRes['skipped']) === 1
        && $bulkRes['skipped'][0]['id'] === $poBulk2->id
        && str_contains($bulkRes['skipped'][0]['reason'], 'Perlu ditinjau manual');

    test_result(
        "6. Konfirmasi massal memotong stok berurutan dari terlama & tepat",
        $bulkOrderCorrect,
        "PO1 ({$poBulk1->po_number}) CONFIRMED, sisa stok: {$sp1->physical_stock}"
    );
    test_result(
        "7. Konfirmasi massal melewati pesanan yang stoknya kurang beserta alasan",
        $bulkSkippedReason,
        "Alasan skip PO2: " . ($bulkRes['skipped'][0]['reason'] ?? 'none')
    );

    // ---------------------------------------------------------
    // Tes 8: Otorisasi Restoran 403 pada endpoint cepat & massal
    // ---------------------------------------------------------
    $reqQuick = Request::create("/api/purchase-orders/{$poBulk2->id}/quick-confirm", 'POST');
    $reqQuick->setUserResolver(fn() => $restUser);
    $resQuick = $poController->quickConfirm($poBulk2->id, $reqQuick);

    $reqBulk = Request::create("/api/purchase-orders/bulk-confirm", 'POST', ['ids' => [$poBulk2->id]]);
    $reqBulk->setUserResolver(fn() => $restUser);
    $resBulk = $poController->bulkConfirm($reqBulk);

    test_result(
        "8. Restoran mendapat 403 pada endpoint quick-confirm & bulk-confirm",
        $resQuick->getStatusCode() === 403 && $resBulk->getStatusCode() === 403,
        "Status codes: quick={$resQuick->getStatusCode()}, bulk={$resBulk->getStatusCode()}"
    );

    // ---------------------------------------------------------
    // Tes 9: Bagian 3 - Default nonaktif & Auto-confirm hanya jika stok cukup penuh
    // ---------------------------------------------------------
    // Cek default kolom auto_confirm_po di DB
    $colDefault = DB::select("SHOW COLUMNS FROM restaurants LIKE 'auto_confirm_po'");
    $isDefaultZero = !empty($colDefault) && ((string)$colDefault[0]->Default === '0');

    $restaurant->auto_confirm_po = true;
    $restaurant->save();
    $restUser->refresh();

    // Buat PO dengan stok cukup (sp1 punya 4, pesan 2)
    $poAutoOk = $poService->createOrder([
        'expected_delivery_date' => date('Y-m-d', strtotime('+1 day')),
        'delivery_address' => 'Jl. Test',
        'status' => 'SUBMITTED',
        'items' => [['supplier_product_id' => $sp1->id, 'ordered_quantity' => 2]],
    ], $restUser);
    $createdPoIds[] = $poAutoOk->id;

    // Buat PO dengan stok kurang (pesan 10, sisa 2)
    $poAutoFail = $poService->createOrder([
        'expected_delivery_date' => date('Y-m-d', strtotime('+1 day')),
        'delivery_address' => 'Jl. Test',
        'status' => 'SUBMITTED',
        'items' => [['supplier_product_id' => $sp1->id, 'ordered_quantity' => 10]],
    ], $restUser);
    $createdPoIds[] = $poAutoFail->id;

    $autoOkValid = $poAutoOk->status === 'CONFIRMED'
        && $poAutoOk->confirmation?->is_auto_confirmed === true
        && $poAutoOk->confirmation?->confirmed_by_user_id === null;
    $autoFailValid = $poAutoFail->status === 'SUBMITTED' && $poAutoFail->confirmation === null;

    test_result(
        "9. Auto-confirm default nonaktif & hanya aktifkan CONFIRMED jika stok cukup penuh",
        $isDefaultZero && $autoOkValid && $autoFailValid,
        "Default=0: " . ($isDefaultZero ? 'Ya' : 'Tidak') . ", PO cukup={$poAutoOk->status} (sistem), PO kurang={$poAutoFail->status}"
    );
} finally {
    // Cleanup data uji agar database kembali bersih
    $restaurant->auto_confirm_po = $origAutoConfirm;
    $restaurant->save();

    $sp1->physical_stock = $origStock1;
    $sp1->unit_price = $origPrice1;
    $sp1->save();

    $sp2->is_active = $origActive2;
    $sp2->save();

    if (!empty($createdPoIds)) {
        $poNumbers = PurchaseOrder::whereIn('id', $createdPoIds)->pluck('po_number')->toArray();
        InventoryLog::whereIn('reference_number', $poNumbers)->delete();
        PurchaseOrder::whereIn('id', $createdPoIds)->delete();
    }
}

echo "\n========================================================\n";
echo "   REKAPITULASI HASIL VERIFIKASI TAHAP 7B               \n";
echo "========================================================\n";
echo " TOTAL TES : " . ($passed + $failed) . "\n";
echo " LULUS     : $passed\n";
echo " GAGAL     : $failed\n";
echo " STATUS    : " . ($failed === 0 ? "SEMUA TES TAHAP 7B LULUS (100% SUKSES)!" : "ADA TES GAGAL") . "\n";
echo "========================================================\n";

exit($failed === 0 ? 0 : 1);


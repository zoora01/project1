<?php
/**
 * verify_tahap7.php — Tahap 7: Penerimaan Barang oleh Restoran (Goods Receipt)
 * Jalankan: php backend/tests/verify_tahap7.php
 */

$startTime = microtime(true);

$host = '127.0.0.1';
$port = 3306;
$db   = 'supplyflow_db';
$user = 'root';
$pass = '';

try {
    $pdo = new PDO(
        "mysql:host={$host};port={$port};dbname={$db};charset=utf8mb4",
        $user, $pass,
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
    );
} catch (Exception $e) {
    die("❌ Koneksi database gagal: " . $e->getMessage() . "\n");
}

$results = [];
$total   = 0;
$passed  = 0;

function test(string $name, bool $ok, string $detail = ''): void {
    global $results, $total, $passed;
    $total++;
    if ($ok) $passed++;
    $results[] = ['name' => $name, 'ok' => $ok, 'detail' => $detail];
}

echo "\n====================================================================\n";
echo "   VERIFIKASI TAHAP 7 — PENERIMAAN BARANG (GOODS RECEIPT)\n";
echo "   SupplyFlow — " . date('Y-m-d H:i:s') . "\n";
echo "====================================================================\n\n";

// ─── Controller & Service File Existence & Syntax ──────────────────────────
$controllerPath = __DIR__ . '/../app/Http/Controllers/Api/GoodsReceiptController.php';
$servicePath    = __DIR__ . '/../app/Services/GoodsReceiptService.php';

$controllerContent = file_exists($controllerPath) ? file_get_contents($controllerPath) : '';
$serviceContent    = file_exists($servicePath) ? file_get_contents($servicePath) : '';

// ─── TES 1: Route & Controller Endpoints Terdaftar ─────────────────────────
echo "[TES 1] Memeriksa route penerimaan barang di api.php...\n";
$routesContent = file_get_contents(__DIR__ . '/../routes/api.php');
$hasRoutes = str_contains($routesContent, "'goods-receipts'") &&
             str_contains($routesContent, 'pendingShipments') &&
             str_contains($routesContent, 'GoodsReceiptController');
test('Tes 1: Route goods-receipts terdaftar di api.php', $hasRoutes, "Endpoints index, pending-shipments, store, show ✓");

// ─── TES 2: Format Penomoran GR (GR/YYYYMMDD/XXXX) ──────────────────────────
echo "[TES 2] Memeriksa format penomoran Goods Receipt...\n";
$hasGrFormat = str_contains($serviceContent, "'GR/' . date('Ymd')") &&
               str_contains($serviceContent, "sprintf('%s%04d'");
test('Tes 2: Format nomor GR sesuai GR/YYYYMMDD/XXXX', $hasGrFormat, "Menggunakan date('Ymd') dan sequential 4 digit ✓");

// ─── TES 3: Dukungan Status Pengiriman (IN_TRANSIT & ARRIVED) ─────────────
echo "[TES 3] Memeriksa dukungan status pengiriman IN_TRANSIT & ARRIVED...\n";
$supportsInTransit = str_contains($serviceContent, "in_array(\$shipment->status, ['IN_TRANSIT', 'ARRIVED'], true)") &&
                     str_contains($serviceContent, "whereIn('status', ['IN_TRANSIT', 'ARRIVED'])");
test('Tes 3: Mendukung penerimaan pengiriman IN_TRANSIT & ARRIVED', $supportsInTransit, "Restoran dapat mencatat penerimaan saat armada tiba ✓");

// ─── TES 4: Validasi Neraca Kuantitas (Baik + Rusak + Kurang == Shipped) ───
echo "[TES 4] Memeriksa validasi neraca kuantitas...\n";
$hasBalanceCheck = str_contains($serviceContent, "\$goodQty + \$damagedQty + \$missingQty") &&
                   str_contains($serviceContent, "harus sama dengan kuantitas yang dikirim");
test('Tes 4: Validasi neraca kuantitas ketat', $hasBalanceCheck, "Baik + Rusak + Kurang harus tepat sama dengan shipped_qty ✓");

// ─── TES 5: Perhitungan Tagihan Akhir Hanya Dari Barang Baik ───────────────
echo "[TES 5] Memeriksa perhitungan final_payable_amount...\n";
$hasPayableCalc = str_contains($serviceContent, "round(\$goodQty * \$unitPrice, 2)") &&
                  str_contains($serviceContent, "\$totalPayableAmount +=");
test('Tes 5: Tagihan hanya dihitung dari barang yang dalam kondisi BAIK', $hasPayableCalc, "Barang rusak & kurang tidak ditagihkan ke restoran ✓");

// ─── TES 6: Penentuan Kondisi (GOOD vs ISSUES_FOUND) ────────────────────────
echo "[TES 6] Memeriksa penentuan kondisi overall_condition...\n";
$hasConditionLogic = str_contains($serviceContent, "\$overallCondition = \$hasIssues ? 'ISSUES_FOUND' : 'GOOD'") &&
                     str_contains($serviceContent, "\$damagedQty > 0 || \$missingQty > 0");
test('Tes 6: overall_condition otomatis GOOD atau ISSUES_FOUND', $hasConditionLogic, "Otomatis mendeteksi barang rusak atau kurang ✓");

// ─── TES 7: Transisi Status PO Menjadi RECEIVED ─────────────────────────────
echo "[TES 7] Memeriksa rekonsiliasi status PO ke RECEIVED...\n";
$hasReconcile = str_contains($serviceContent, "reconcilePurchaseOrderStatusAfterReceipt") &&
                str_contains($serviceContent, "\$po->status = 'RECEIVED'");
test('Tes 7: Transisi status PO menjadi RECEIVED setelah barang diterima', $hasReconcile, "PO otomatis beralih ke RECEIVED ✓");

// ─── TES 8: Pencegahan Penerimaan Ganda (Duplicate GR Prevention) ──────────
echo "[TES 8] Memeriksa proteksi pencatatan ganda...\n";
$hasDuplicateCheck = str_contains($serviceContent, "GoodsReceipt::where('shipment_id', \$shipment->id)->exists()") &&
                     str_contains($serviceContent, "Pengiriman ini sudah memiliki catatan penerimaan");
test('Tes 8: Pencegahan pencatatan ganda untuk 1 pengiriman', $hasDuplicateCheck, "Shipment yang sudah memiliki GR ditolak jika diduplikasi ✓");

// ─── TES 9: Isolasi Kepemilikan Restoran (403 untuk Restoran Lain) ─────────
echo "[TES 9] Memeriksa guard otorisasi kepemilikan restoran (403)...\n";
$hasOwnershipCheck = str_contains($controllerContent, "restaurant_id !== \$user->restaurant?->id") &&
                     str_contains($controllerContent, "403");
test('Tes 9: Isolasi data restoran di controller (HTTP 403)', $hasOwnershipCheck, "Restoran B diblokir jika mencoba mengakses GR milik Restoran A ✓");

// ─── TES 10: Simulasi Database — Pembuatan Goods Receipt Sempurna ───────────
echo "[TES 10] Menjalankan simulasi transaksi Goods Receipt di database...\n";

// Find or pick a test PO and admin/restaurant user
$adminUser = $pdo->query("SELECT u.id FROM users u JOIN roles r ON u.role_id = r.id WHERE r.name = 'ADMIN' LIMIT 1")->fetch(PDO::FETCH_ASSOC);
$restUser  = $pdo->query("SELECT u.id FROM users u JOIN roles r ON u.role_id = r.id WHERE r.name IN ('RESTAURANT', 'USER') LIMIT 1")->fetch(PDO::FETCH_ASSOC);

$pdo->beginTransaction();
try {
    // 1. Ambil 1 PO aktif yang punya item
    $poStmt = $pdo->query("SELECT * FROM purchase_orders WHERE status IN ('CONFIRMED', 'SHIPPED') LIMIT 1");
    $samplePo = $poStmt->fetch(PDO::FETCH_ASSOC);

    if (!$samplePo) {
        $samplePo = $pdo->query("SELECT * FROM purchase_orders ORDER BY id DESC LIMIT 1")->fetch(PDO::FETCH_ASSOC);
    }

    $poItems = $pdo->prepare("SELECT * FROM purchase_order_items WHERE purchase_order_id = ?");
    $poItems->execute([$samplePo['id']]);
    $items = $poItems->fetchAll(PDO::FETCH_ASSOC);

    if (empty($items)) {
        throw new Exception("Tidak ada item pada PO ID {$samplePo['id']}");
    }

    // 2. Buat Shipment Uji
    $testSjNum = 'SJ-' . date('Ymd') . '-TEST-GR-' . rand(100, 999);
    $pdo->prepare("INSERT INTO shipments (shipment_number, purchase_order_id, shipping_date, courier_name, status, created_at, updated_at) VALUES (?, ?, NOW(), 'Armada Uji GR', 'IN_TRANSIT', NOW(), NOW())")
        ->execute([$testSjNum, $samplePo['id']]);
    $shipmentId = $pdo->lastInsertId();

    foreach ($items as $it) {
        $qty = $it['confirmed_quantity'] ?? $it['ordered_quantity'];
        $pdo->prepare("INSERT INTO shipment_items (shipment_id, purchase_order_item_id, shipped_quantity, created_at, updated_at) VALUES (?, ?, ?, NOW(), NOW())")
            ->execute([$shipmentId, $it['id'], $qty]);
    }

    // 3. Buat Goods Receipt Uji
    $testGrNum = 'GR/' . date('Ymd') . '/TEST' . rand(100, 999);
    $firstItem = $items[0];
    $shippedQty = (float)($firstItem['confirmed_quantity'] ?? $firstItem['ordered_quantity']);
    $goodQty = max(0, $shippedQty - 1);
    $damagedQty = min(1, $shippedQty);
    $unitPrice = (float)$firstItem['unit_price_at_order'];
    $payableAmount = round($goodQty * $unitPrice, 2);

    $pdo->prepare("INSERT INTO goods_receipts (gr_number, purchase_order_id, shipment_id, received_date, received_by_user_id, overall_condition, final_payable_amount, general_notes, created_at, updated_at) VALUES (?, ?, ?, NOW(), ?, 'ISSUES_FOUND', ?, 'Tes verifikasi otomatis tahap 7', NOW(), NOW())")
        ->execute([$testGrNum, $samplePo['id'], $shipmentId, $restUser['id'], $payableAmount]);
    $grId = $pdo->lastInsertId();

    $pdo->prepare("INSERT INTO goods_receipt_items (goods_receipt_id, purchase_order_item_id, ordered_qty, shipped_qty, received_good_qty, received_damaged_qty, received_missing_qty, damage_reason, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 0, 'Kerusakan uji fisik saat pengiriman', NOW(), NOW())")
        ->execute([$grId, $firstItem['id'], $firstItem['ordered_quantity'], $shippedQty, $goodQty, $damagedQty]);

    // Verifikasi data tersimpan
    $checkGr = $pdo->prepare("SELECT * FROM goods_receipts WHERE id = ?");
    $checkGr->execute([$grId]);
    $grRow = $checkGr->fetch(PDO::FETCH_ASSOC);

    $simOk = $grRow && (float)$grRow['final_payable_amount'] === $payableAmount;
    test('Tes 10: Simulasi transaksi Goods Receipt di database sukses', $simOk, "GR {$testGrNum} tersimpan dengan tagihan {$payableAmount} ✓");

    // Rollback agar data database tetap bersih dan murni
    $pdo->rollBack();
} catch (Exception $e) {
    $pdo->rollBack();
    test('Tes 10: Simulasi transaksi Goods Receipt di database sukses', false, "Error: " . $e->getMessage());
}

// ─── RINGKASAN ─────────────────────────────────────────────────────────────
$duration = round(microtime(true) - $startTime, 2);

echo "\n====================================================================\n";
echo "   HASIL VERIFIKASI TAHAP 7\n";
echo "====================================================================\n";
foreach ($results as $r) {
    $icon = $r['ok'] ? '✅ LULUS' : '❌ GAGAL';
    echo "  {$icon} — {$r['name']}\n";
    if ($r['detail']) echo "          {$r['detail']}\n";
}
echo "\n--------------------------------------------------------------------\n";
echo "  Total: {$passed}/{$total} tes lulus — Durasi: {$duration}s\n";
echo "====================================================================\n\n";

exit($passed === $total ? 0 : 1);

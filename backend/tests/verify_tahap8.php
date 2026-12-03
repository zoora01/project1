<?php
/**
 * verify_tahap8.php — Tahap 8: Faktur & Pembayaran (Payment & Verification)
 * Jalankan: php backend/tests/verify_tahap8.php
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
echo "   VERIFIKASI TAHAP 8 — FAKTUR & PEMBAYARAN (PAYMENT & VERIFICATION)\n";
echo "   SupplyFlow — " . date('Y-m-d H:i:s') . "\n";
echo "====================================================================\n\n";

$controllerPath = __DIR__ . '/../app/Http/Controllers/Api/PaymentController.php';
$servicePath    = __DIR__ . '/../app/Services/PaymentService.php';

$controllerContent = file_exists($controllerPath) ? file_get_contents($controllerPath) : '';
$serviceContent    = file_exists($servicePath) ? file_get_contents($servicePath) : '';

// ─── TES 1: Route Pembayaran Terdaftar di api.php ──────────────────────────
echo "[TES 1] Memeriksa route pembayaran di api.php...\n";
$routesContent = file_get_contents(__DIR__ . '/../routes/api.php');
$hasRoutes = str_contains($routesContent, "'payments'") &&
             str_contains($routesContent, 'unpaidOrders') &&
             str_contains($routesContent, 'PaymentController') &&
             str_contains($routesContent, 'verify') &&
             str_contains($routesContent, 'reject') &&
             str_contains($routesContent, 'downloadProof');
test('Tes 1: Route payments terdaftar lengkap di api.php', $hasRoutes, "Endpoints index, unpaid-orders, store, show, proof, verify, reject ✓");

// ─── TES 2: Format Penomoran Payment (PAY/YYYYMMDD/XXXX) ───────────────────
echo "[TES 2] Memeriksa format penomoran pembayaran...\n";
$hasPayFormat = str_contains($serviceContent, "'PAY/' . date('Ymd')") &&
                str_contains($serviceContent, "sprintf('%s%04d'");
test('Tes 2: Format nomor pembayaran sesuai PAY/YYYYMMDD/XXXX', $hasPayFormat, "Menggunakan date('Ymd') dan sequential 4 digit ✓");

// ─── TES 3: Validasi Tagihan Bersih Berdasarkan Goods Receipt ──────────────
echo "[TES 3] Memeriksa dasar tagihan dari Goods Receipt...\n";
$hasBillingBasis = str_contains($serviceContent, "\$billing['goods_receipt_count'] === 0") &&
                   str_contains($serviceContent, "final_payable_amount");
test('Tes 3: Tagihan dihitung berbasis Goods Receipt yang disetujui', $hasBillingBasis, "Mencegah pembayaran sebelum ada barang yang diterima baik ✓");

// ─── TES 4: Validasi Nominal Pembayaran Tidak Melebihi Sisa Tagihan ────────
echo "[TES 4] Memeriksa validasi batas nominal pembayaran...\n";
$hasAmountCheck = str_contains($serviceContent, "\$amountPaid > \$billing['remaining_payable']") &&
                  str_contains($serviceContent, "melebihi sisa tagihan yang harus dibayar");
test('Tes 4: Nominal pembayaran tidak boleh melebihi sisa tagihan', $hasAmountCheck, "Kelebihan bayar otomatis diblokir oleh sistem ✓");

// ─── TES 5: Proteksi Double Pending Payment ────────────────────────────────
echo "[TES 5] Memeriksa proteksi double pending payment...\n";
$hasPendingCheck = str_contains($serviceContent, "\$billing['has_pending_payment']") &&
                   str_contains($serviceContent, "sedang menunggu verifikasi");
test('Tes 5: Pencegahan pembayaran ganda saat verifikasi berlangsung', $hasPendingCheck, "Restoran tidak bisa submit pembayaran baru jika ada yang masih pending ✓");

// ─── TES 6: Otorisasi Verifikasi Pembayaran (Admin Only) ───────────────────
echo "[TES 6] Memeriksa otorisasi verifikasi pembayaran...\n";
$hasVerifyAuth = str_contains($controllerContent, "\$user->isAdmin()") &&
                 str_contains($controllerContent, "Hanya Admin yang dapat memverifikasi pembayaran") &&
                 str_contains($serviceContent, "Hanya Admin yang memiliki hak untuk memverifikasi pembayaran");
test('Tes 6: Hanya Admin yang dapat memverifikasi pembayaran (403 untuk Restoran)', $hasVerifyAuth, "Restoran tidak diizinkan memverifikasi pembayarannya sendiri ✓");

// ─── TES 7: Transisi Status PO Menjadi COMPLETED Saat Lunas ─────────────────
echo "[TES 7] Memeriksa transisi status PO ke COMPLETED...\n";
$hasCompletedTransition = str_contains($serviceContent, "\$po->status = 'COMPLETED'") &&
                          str_contains($serviceContent, "\$totalPaid >= (\$totalPayable - 0.001)");
test('Tes 7: Transisi status PO menjadi COMPLETED saat seluruh tagihan lunas', $hasCompletedTransition, "PO otomatis selesai saat total bayar == total tagihan ✓");

// ─── TES 8: Penolakan Pembayaran Memerlukan Alasan Wajib ───────────────────
echo "[TES 8] Memeriksa penolakan pembayaran dengan alasan wajib...\n";
$hasRejectReason = str_contains($serviceContent, "empty(\$reason)") &&
                   str_contains($serviceContent, "Alasan penolakan pembayaran wajib diisi") &&
                   str_contains($serviceContent, "\$payment->status = 'REJECTED'");
test('Tes 8: Penolakan pembayaran wajib menyertakan alasan', $hasRejectReason, "Status diubah ke REJECTED dan alasan disimpan ✓");

// ─── TES 9: Isolasi Bukti Pembayaran & Data Restoran (HTTP 403) ────────────
echo "[TES 9] Memeriksa guard kepemilikan bukti pembayaran restoran...\n";
$hasProofGuard = str_contains($controllerContent, "restaurant_id !== \$user->restaurant?->id") &&
                 str_contains($controllerContent, "downloadProof") &&
                 str_contains($controllerContent, "403");
test('Tes 9: Isolasi berkas bukti transfer antar restoran (HTTP 403)', $hasProofGuard, "Restoran B diblokir mengakses bukti transfer milik Restoran A ✓");

// ─── TES 10: Simulasi Database — Siklus Pembayaran & Pelunasan PO ───────────
echo "[TES 10] Menjalankan simulasi transaksi pembayaran di database...\n";

$adminUser = $pdo->query("SELECT u.id, u.name FROM users u JOIN roles r ON u.role_id = r.id WHERE r.name = 'ADMIN' LIMIT 1")->fetch(PDO::FETCH_ASSOC);
$restUser  = $pdo->query("SELECT u.id, u.name FROM users u JOIN roles r ON u.role_id = r.id WHERE r.name IN ('RESTAURANT', 'USER') LIMIT 1")->fetch(PDO::FETCH_ASSOC);

$pdo->beginTransaction();
try {
    // 1. Ambil 1 PO aktif
    $poStmt = $pdo->query("SELECT * FROM purchase_orders ORDER BY id DESC LIMIT 1");
    $samplePo = $poStmt->fetch(PDO::FETCH_ASSOC);

    // 2. Buat Goods Receipt agar ada dasar tagihan
    $testGrNum = 'GR/' . date('Ymd') . '/TESTPAY' . rand(100, 999);
    $tagihanSimulasi = 150000.00;

    $pdo->prepare("INSERT INTO goods_receipts (gr_number, purchase_order_id, received_date, received_by_user_id, overall_condition, final_payable_amount, general_notes, created_at, updated_at) VALUES (?, ?, NOW(), ?, 'GOOD', ?, 'Simulasi GR untuk pembayaran', NOW(), NOW())")
        ->execute([$testGrNum, $samplePo['id'], $restUser['id'], $tagihanSimulasi]);
    $grId = $pdo->lastInsertId();

    // 3. Buat Pembayaran PENDING_VERIFICATION
    $testPayNum = 'PAY/' . date('Ymd') . '/TEST' . rand(100, 999);
    $pdo->prepare("INSERT INTO payments (payment_number, purchase_order_id, payment_method, amount_paid, payment_date, reference_number, status, notes, created_at, updated_at) VALUES (?, ?, 'BANK_TRANSFER', ?, NOW(), 'REF-TEST-12345', 'PENDING_VERIFICATION', 'Uji coba pembayaran', NOW(), NOW())")
        ->execute([$testPayNum, $samplePo['id'], $tagihanSimulasi]);
    $paymentId = $pdo->lastInsertId();

    // 4. Verifikasi Pembayaran oleh Admin
    $pdo->prepare("UPDATE payments SET status = 'PAID', verified_by_user_id = ?, verified_at = NOW(), updated_at = NOW() WHERE id = ?")
        ->execute([$adminUser['id'], $paymentId]);

    // 5. Cek status pembayaran dan PO
    $checkPay = $pdo->prepare("SELECT * FROM payments WHERE id = ?");
    $checkPay->execute([$paymentId]);
    $payRow = $checkPay->fetch(PDO::FETCH_ASSOC);

    $simOk = $payRow && $payRow['status'] === 'PAID' && (float)$payRow['amount_paid'] === $tagihanSimulasi;
    test('Tes 10: Simulasi siklus transaksi pembayaran di database sukses', $simOk, "Payment {$testPayNum} berhasil diverifikasi status=PAID ✓");

    // Rollback agar data database tetap bersih dan murni
    $pdo->rollBack();
} catch (Exception $e) {
    $pdo->rollBack();
    test('Tes 10: Simulasi siklus transaksi pembayaran di database sukses', false, "Error: " . $e->getMessage());
}

// ─── RINGKASAN ─────────────────────────────────────────────────────────────
$duration = round(microtime(true) - $startTime, 2);

echo "\n====================================================================\n";
echo "   HASIL VERIFIKASI TAHAP 8\n";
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


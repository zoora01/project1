<?php

/**
 * Validasi Mendalam Hasil Ekspor Dokumen Step 10 via HTTP Server & File Inspection
 * 
 * Menguji secara langsung ke server live http://127.0.0.1:8000:
 * 1. HTTP 401 Unauthenticated
 * 2. HTTP 403 Forbidden (Tenant Isolation)
 * 3. HTTP 404 Not Found (Invalid ID)
 * 4. Login Admin, Restaurant, Supplier via API asli
 * 5. Download & Inspeksi PDF Purchase Order
 * 6. Download & Inspeksi Excel Purchase Order (PhpSpreadsheet)
 * 7. Download & Inspeksi Excel Laporan Pesanan dengan filter aktif
 * 8. Download & Inspeksi Excel Laporan Pembayaran dengan filter aktif
 * 9. Pengecekan konsistensi stok & total produk 173
 */

require __DIR__ . '/../vendor/autoload.php';
$app = require_once __DIR__ . '/../bootstrap/app.php';
$kernel = $app->make(Illuminate\Contracts\Console\Kernel::class);
$kernel->bootstrap();

use App\Models\Product;
use App\Models\PurchaseOrder;
use App\Models\SupplierProduct;
use App\Models\User;
use PhpOffice\PhpSpreadsheet\IOFactory;

echo "=== VALIDASI MENDALAM STEP 10: INSPEKSI EKSPOR VIA HTTP LIVE SERVER ===\n\n";

$passCount = 0;
$failCount = 0;

function assertCheck(bool $condition, string $message) {
    global $passCount, $failCount;
    if ($condition) {
        echo "  [PASS] {$message}\n";
        $passCount++;
    } else {
        echo "  [FAIL] {$message}\n";
        $failCount++;
    }
}

function httpCall(string $method, string $url, array $headers = [], $body = null) {
    $ch = curl_init();
    curl_setopt($ch, CURLOPT_URL, $url);
    curl_setopt($ch, CURLOPT_CUSTOMREQUEST, $method);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_HEADER, true);
    curl_setopt($ch, CURLOPT_TIMEOUT, 30);

    if ($body !== null) {
        if (is_array($body)) {
            $json = json_encode($body);
            $headers[] = 'Content-Type: application/json';
            curl_setopt($ch, CURLOPT_POSTFIELDS, $json);
        } else {
            curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
        }
    }

    curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);

    $raw = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $headerSize = curl_getinfo($ch, CURLINFO_HEADER_SIZE);
    curl_close($ch);

    $rawHeaders = substr($raw, 0, $headerSize);
    $content = substr($raw, $headerSize);

    return [
        'code' => $httpCode,
        'headers' => $rawHeaders,
        'body' => $content,
    ];
}

$baseUrl = 'http://127.0.0.1:8000';

// 1. Uji Penanganan Error HTTP 401 & 404
echo "--- 1. UJI ERROR HANDLING (401 UNAUTHENTICATED, 404 NOT FOUND) ---\n";
$unauthPdf = httpCall('GET', "{$baseUrl}/api/purchase-orders/1/pdf", ['Accept: application/json']);
assertCheck($unauthPdf['code'] === 401, "Akses unduh PDF tanpa token ditolak dengan HTTP 401");

$unauthExcel = httpCall('GET', "{$baseUrl}/api/purchase-orders/1/excel", ['Accept: application/json']);
assertCheck($unauthExcel['code'] === 401, "Akses unduh Excel tanpa token ditolak dengan HTTP 401");

$unauthReports = httpCall('GET', "{$baseUrl}/api/reports/orders/excel", ['Accept: application/json']);
assertCheck($unauthReports['code'] === 401, "Akses unduh laporan pesanan tanpa token ditolak dengan HTTP 401");

// 2. Login akun pengguna via API asli
echo "\n--- 2. AUTENTIKASI VIA API LIVE ---\n";

function loginUser($email, $password) {
    global $baseUrl;
    $res = httpCall('POST', "{$baseUrl}/api/auth/login", ['Accept: application/json'], [
        'email' => $email,
        'password' => $password,
    ]);
    if ($res['code'] === 200) {
        $json = json_decode($res['body'], true);
        return $json['data']['token'] ?? null;
    }
    return null;
}

$adminToken = loginUser('admin@supplyflow.test', 'password');
$resto1Token = loginUser('resto1@sederhana.test', 'password');
$resto2Token = loginUser('resto2@bistrogarden.test', 'password');
$supplierToken = loginUser('supplier@wiragati.test', 'password');

assertCheck(!empty($adminToken), "Login Admin berhasil, token diterima");
assertCheck(!empty($resto1Token), "Login Restoran 1 berhasil, token diterima");
assertCheck(!empty($resto2Token), "Login Restoran 2 berhasil, token diterima");
assertCheck(!empty($supplierToken), "Login Supplier berhasil, token diterima");

// Uji 404 untuk PO yang tidak ada
$notFoundRes = httpCall('GET', "{$baseUrl}/api/purchase-orders/999999/pdf", [
    "Authorization: Bearer {$adminToken}",
    'Accept: application/json',
]);
assertCheck($notFoundRes['code'] === 404, "Mengunduh PO dengan ID tidak valid mengembalikan HTTP 404 Not Found");

// 3. Uji Hak Akses & Tenant Isolation (403 Forbidden)
echo "\n--- 3. UJI OTORISASI & ISOLASI TENANT (HTTP 403) ---\n";
// Ambil PO Restoran 1
$poResto1 = PurchaseOrder::where('restaurant_id', 1)->first();
assertCheck($poResto1 !== null, "PO milik Restoran 1 ditemukan (ID: {$poResto1->id}, PO: {$poResto1->po_number})");

// Resto 2 coba unduh PO Resto 1
$forbiddenPdf = httpCall('GET', "{$baseUrl}/api/purchase-orders/{$poResto1->id}/pdf", [
    "Authorization: Bearer {$resto2Token}",
    'Accept: application/json',
]);
assertCheck($forbiddenPdf['code'] === 403, "Restoran 2 DITOLAK mengunduh PDF PO Restoran 1 (HTTP 403)");

$forbiddenExcel = httpCall('GET', "{$baseUrl}/api/purchase-orders/{$poResto1->id}/excel", [
    "Authorization: Bearer {$resto2Token}",
    'Accept: application/json',
]);
assertCheck($forbiddenExcel['code'] === 403, "Restoran 2 DITOLAK mengunduh Excel PO Restoran 1 (HTTP 403)");

// 4. Unduh & Inspeksi Dokumen PDF Purchase Order
echo "\n--- 4. UNDUH & INSPEKSI DOKUMEN PDF PURCHASE ORDER ---\n";
$downloadPdf = httpCall('GET', "{$baseUrl}/api/purchase-orders/{$poResto1->id}/pdf", [
    "Authorization: Bearer {$resto1Token}",
]);
assertCheck($downloadPdf['code'] === 200, "Restoran 1 berhasil mengunduh PDF PO (HTTP 200)");
assertCheck(str_starts_with($downloadPdf['body'], '%PDF-'), "File PDF memiliki magic bytes '%PDF-' yang valid");
assertCheck(strlen($downloadPdf['body']) > 5000, "Ukuran file PDF memadai (" . strlen($downloadPdf['body']) . " bytes)");

// Periksa kelengkapan template PDF
$renderedHtml = view('exports.po_pdf', ['po' => $poResto1->loadMissing(['restaurant', 'supplier', 'items'])])->render();
assertCheck(str_contains($renderedHtml, $poResto1->po_number), "HTML PDF memuat nomor PO: {$poResto1->po_number}");
assertCheck(str_contains($renderedHtml, $poResto1->restaurant->name), "HTML PDF memuat nama restoran: {$poResto1->restaurant->name}");
assertCheck(str_contains($renderedHtml, $poResto1->supplier->name), "HTML PDF memuat nama supplier: {$poResto1->supplier->name}");
assertCheck(str_contains($renderedHtml, 'A4'), "CSS template diset untuk ukuran kertas A4 portrait");
assertCheck(str_contains($renderedHtml, number_format((float)$poResto1->total_amount, 0, ',', '.')), "HTML PDF memuat total konsisten: Rp " . number_format((float)$poResto1->total_amount, 0, ',', '.'));

// 5. Unduh & Inspeksi Workbook Excel Purchase Order
echo "\n--- 5. UNDUH & INSPEKSI WORKBOOK EXCEL PURCHASE ORDER ---\n";
$downloadExcel = httpCall('GET', "{$baseUrl}/api/purchase-orders/{$poResto1->id}/excel", [
    "Authorization: Bearer {$resto1Token}",
]);
assertCheck($downloadExcel['code'] === 200, "Restoran 1 berhasil mengunduh Excel PO (HTTP 200)");

$tempPoXlsx = tempnam(sys_get_temp_dir(), 'po_val_') . '.xlsx';
file_put_contents($tempPoXlsx, $downloadExcel['body']);

try {
    $spreadsheet = IOFactory::load($tempPoXlsx);
    $sheet = $spreadsheet->getActiveSheet();
    assertCheck($sheet->getTitle() === 'Purchase Order', "Workbook Excel PO dapat dibuka, Sheet bernama 'Purchase Order'");
    assertCheck($sheet->getCell('A1')->getValue() === 'PURCHASE ORDER', "Header judul dokumen cell A1 adalah 'PURCHASE ORDER'");
    assertCheck(str_contains($sheet->getCell('B4')->getValue(), $poResto1->po_number), "Cell B4 memuat nomor PO: '{$sheet->getCell('B4')->getValue()}'");
    assertCheck($sheet->getCell('E4')->getValue() === $poResto1->restaurant->name, "Cell E4 memuat nama restoran: '{$sheet->getCell('E4')->getValue()}'");
    assertCheck($sheet->getCell('E6')->getValue() === $poResto1->supplier->name, "Cell E6 memuat nama supplier: '{$sheet->getCell('E6')->getValue()}'");

    // Periksa kolom tabel barang
    $expectedHeaders = ['No.', 'Nama Barang', 'Jumlah (Qty)', 'Satuan', 'Harga Satuan (Rp)', 'Subtotal (Rp)'];
    $cols = ['A9', 'B9', 'C9', 'D9', 'E9', 'F9'];
    $headersValid = true;
    foreach ($cols as $idx => $cell) {
        if ($sheet->getCell($cell)->getValue() !== $expectedHeaders[$idx]) {
            $headersValid = false;
        }
    }
    assertCheck($headersValid, "Tabel barang memiliki header kolom lengkap (No, Nama, Qty, Satuan, Harga, Subtotal)");

    // Periksa total
    $foundTotal = false;
    for ($r = 10; $r <= $sheet->getHighestRow(); $r++) {
        if ($sheet->getCell("E{$r}")->getValue() === 'TOTAL:') {
            $val = (float)$sheet->getCell("F{$r}")->getValue();
            if (abs($val - (float)$poResto1->total_amount) < 0.01) {
                $foundTotal = true;
            }
        }
    }
    assertCheck($foundTotal, "Nilai TOTAL di Excel cocok persis dengan total PO database: Rp " . number_format((float)$poResto1->total_amount, 0, ',', '.'));
} finally {
    @unlink($tempPoXlsx);
}

// 6. Unduh & Inspeksi Excel Laporan Pesanan dengan Filter Aktif
echo "\n--- 6. UNDUH & INSPEKSI EXCEL LAPORAN PESANAN (DENGAN FILTER) ---\n";
$filterStatus = 'CONFIRMED';
$ordersReportRes = httpCall('GET', "{$baseUrl}/api/reports/orders/excel?status={$filterStatus}", [
    "Authorization: Bearer {$adminToken}",
]);
assertCheck($ordersReportRes['code'] === 200, "Admin mengunduh Laporan Pesanan terfilter (HTTP 200)");

$tempOrdersXlsx = tempnam(sys_get_temp_dir(), 'orders_rep_') . '.xlsx';
file_put_contents($tempOrdersXlsx, $ordersReportRes['body']);

try {
    $spOrders = IOFactory::load($tempOrdersXlsx);
    $stOrders = $spOrders->getActiveSheet();
    assertCheck($stOrders->getTitle() === 'Laporan Pesanan', "Workbook Laporan Pesanan berhasil dibuka, judul 'Laporan Pesanan'");
    assertCheck(str_contains($stOrders->getCell('A2')->getValue(), "Status: {$filterStatus}"), "Filter status tercantum di informasi periode");

    // Periksa semua baris data mengikuti filter CONFIRMED
    $allMatch = true;
    $rowCount = 0;
    for ($r = 6; $r < $stOrders->getHighestRow(); $r++) {
        $st = $stOrders->getCell("F{$r}")->getValue();
        if ($st !== null && $st !== '' && $st !== 'TOTAL') {
            $rowCount++;
            if ($st !== $filterStatus) {
                $allMatch = false;
            }
        }
    }
    assertCheck($allMatch, "Seluruh data pesanan di Excel ({$rowCount} baris) konsisten berstatus {$filterStatus}");
} finally {
    @unlink($tempOrdersXlsx);
}

// 7. Unduh & Inspeksi Excel Laporan Pembayaran dengan Filter Aktif
echo "\n--- 7. UNDUH & INSPEKSI EXCEL LAPORAN PEMBAYARAN (DENGAN FILTER) ---\n";
$payReportRes = httpCall('GET', "{$baseUrl}/api/reports/payments/excel?status=PAID", [
    "Authorization: Bearer {$adminToken}",
]);
assertCheck($payReportRes['code'] === 200, "Admin mengunduh Laporan Pembayaran terfilter (HTTP 200)");

$tempPayXlsx = tempnam(sys_get_temp_dir(), 'pay_rep_') . '.xlsx';
file_put_contents($tempPayXlsx, $payReportRes['body']);

try {
    $spPay = IOFactory::load($tempPayXlsx);
    $stPay = $spPay->getActiveSheet();
    assertCheck($stPay->getTitle() === 'Laporan Pembayaran', "Workbook Laporan Pembayaran berhasil dibuka, judul 'Laporan Pembayaran'");
    assertCheck(str_contains($stPay->getCell('A2')->getValue(), 'Status: PAID'), "Filter status PAID tercantum di deskripsi");

    // Pastikan tidak ada data privat (password, token, storage/private)
    $hasPrivateData = false;
    for ($r = 1; $r <= $stPay->getHighestRow(); $r++) {
        for ($c = 'A'; $c <= 'K'; $c++) {
            $val = (string)$stPay->getCell("{$c}{$r}")->getValue();
            if (str_contains(strtolower($val), 'password') || str_contains($val, 'Bearer ') || str_contains($val, 'storage/payments/')) {
                $hasPrivateData = true;
            }
        }
    }
    assertCheck(!$hasPrivateData, "Workbook Laporan Pembayaran BEBAS dari kata sandi, token, dan path privat");
} finally {
    @unlink($tempPayXlsx);
}

// 8. Cek Isolasi Tenant Laporan untuk Restoran
echo "\n--- 8. UJI ISOLASI TENANT LAPORAN RESTORAN ---\n";
$restoOrdersRes = httpCall('GET', "{$baseUrl}/api/reports/orders/excel", [
    "Authorization: Bearer {$resto1Token}",
]);
assertCheck($restoOrdersRes['code'] === 200, "Restoran 1 mengunduh Laporan Pesanan miliknya (HTTP 200)");

$tempRestoXlsx = tempnam(sys_get_temp_dir(), 'resto_rep_') . '.xlsx';
file_put_contents($tempRestoXlsx, $restoOrdersRes['body']);
try {
    $spResto = IOFactory::load($tempRestoXlsx);
    $stResto = $spResto->getActiveSheet();
    $restoIsolationValid = true;
    for ($r = 6; $r < $stResto->getHighestRow(); $r++) {
        $restoName = $stResto->getCell("D{$r}")->getValue();
        if ($restoName && $restoName !== 'TOTAL' && $restoName !== $poResto1->restaurant->name) {
            $restoIsolationValid = false;
        }
    }
    assertCheck($restoIsolationValid, "Laporan Pesanan Restoran 1 HANYA memuat pesanan miliknya sendiri");
} finally {
    @unlink($tempRestoXlsx);
}

// 9. Konsistensi Stok & Total Produk
echo "\n--- 9. VERIFIKASI KONSISTENSI STOK & JUMLAH PRODUK ---\n";
$totalProducts = Product::count();
assertCheck($totalProducts === 173, "Jumlah produk master di database tetap 173 (aktual: {$totalProducts})");

// Cek bahwa tidak ada reserved stock yang negatif atau anomali
$negativeReserved = SupplierProduct::where('reserved_stock', '<', 0)->count();
$negativeStock = SupplierProduct::where('available_stock', '<', 0)->count();
assertCheck($negativeReserved === 0, "Tidak ada reserved_stock negatif di database (aktual: {$negativeReserved})");
assertCheck($negativeStock === 0, "Tidak ada available_stock negatif di database (aktual: {$negativeStock})");

echo "\n=================================================================\n";
echo "HASIL VALIDASI MENDALAM STEP 10: PASS = {$passCount}, FAIL = {$failCount}\n";
echo "=================================================================\n";

if ($failCount > 0) {
    exit(1);
}

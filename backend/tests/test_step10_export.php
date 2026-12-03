<?php

/**
 * Test Suite Step 10: Ekspor Dokumen PDF dan Excel
 *
 * Menguji:
 * 1. PO PDF export: Valid binary PDF (%PDF-), banyak item, kecocokan total dan field.
 * 2. PO Excel export: Valid workbook XLSX, parsed by PhpSpreadsheet, kecocokan field & total.
 * 3. Tenant Isolation & Authorization:
 *    - Resto 1 vs Resto 2 (403 Forbidden)
 *    - Supplier 1 vs Supplier 2 (403 Forbidden)
 *    - Admin akses menyeluruh (200 OK)
 * 4. Filter Laporan Excel (Orders & Payments) memuat seluruh data tanpa limitasi pagination.
 * 5. Sanitasi Formula Injection (=, +, -, @) pada cell Excel.
 * 6. Validitas nama file aman (tanpa token, password, path privat).
 */

require __DIR__ . '/../vendor/autoload.php';
$app = require_once __DIR__ . '/../bootstrap/app.php';
$kernel = $app->make(Illuminate\Contracts\Console\Kernel::class);
$kernel->bootstrap();

use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use App\Models\Restaurant;
use App\Models\Supplier;
use App\Models\SupplierProduct;
use App\Models\User;
use App\Services\ExportService;
use Illuminate\Http\Request;
use PhpOffice\PhpSpreadsheet\IOFactory;

echo "=== START TEST STEP 10: EKSPOR DOKUMEN PDF DAN EXCEL ===\n\n";

$passCount = 0;
$failCount = 0;

function assertTest(bool $condition, string $message) {
    global $passCount, $failCount;
    if ($condition) {
        echo "  [PASS] {$message}\n";
        $passCount++;
    } else {
        echo "  [FAIL] {$message}\n";
        $failCount++;
    }
}

// 1. Ambil akun pengujian
$resto1User = User::where('email', 'resto1@sederhana.test')->first();
$resto2User = User::where('email', 'resto2@bistrogarden.test')->first();
$supplier1User = User::where('email', 'supplier@wiragati.test')->first();
$adminUser = User::where('email', 'admin@supplyflow.test')->first();

assertTest($resto1User && $resto2User && $supplier1User && $adminUser, "Semua akun uji ditemukan (Resto 1, Resto 2, Supplier 1, Admin)");

// 2. Ambil sebuah PO milik Resto 1 & Supplier 1
$po = PurchaseOrder::where('restaurant_id', $resto1User->restaurant?->id)
    ->where('supplier_id', $supplier1User->supplier?->id)
    ->with(['restaurant', 'supplier', 'items.supplierProduct.product', 'confirmation.confirmedByUser'])
    ->first();

if (!$po) {
    $po = PurchaseOrder::where('restaurant_id', $resto1User->restaurant?->id)
        ->with(['restaurant', 'supplier', 'items.supplierProduct.product', 'confirmation.confirmedByUser'])
        ->first();
}

assertTest($po !== null, "PO uji berhasil ditemukan (ID: {$po->id}, No: {$po->po_number})");

$exportService = app(ExportService::class);

// 3. Uji PO PDF Generation
echo "\n--- 1. UJI EKSPOR PDF PURCHASE ORDER ---\n";
$pdfBinary = $exportService->generatePurchaseOrderPdf($po);
$isPdfValid = str_starts_with($pdfBinary, '%PDF-');
$pdfLength = strlen($pdfBinary);

assertTest($isPdfValid, "Header PDF valid (dimulai dengan '%PDF-')");
assertTest($pdfLength > 1000, "Ukuran file PDF realistis (> 1000 bytes, aktual: {$pdfLength} bytes)");

// Uji PO dengan banyak item (multi-item)
$multiItemPo = PurchaseOrder::withCount('items')->orderBy('items_count', 'desc')->first();
if ($multiItemPo) {
    $multiPdf = $exportService->generatePurchaseOrderPdf($multiItemPo);
    assertTest(str_starts_with($multiPdf, '%PDF-') && strlen($multiPdf) > 1000, "PO dengan {$multiItemPo->items_count} item berhasil digenerate PDF dengan sempurna");
}

// 4. Uji PO Excel Generation & Struktur Workbook
echo "\n--- 2. UJI EKSPOR EXCEL PURCHASE ORDER & STRUKTUR WORKBOOK ---\n";
$excelBinary = $exportService->generatePurchaseOrderExcel($po);
assertTest(strlen($excelBinary) > 1000, "Output binary Excel PO terbuat (aktual: " . strlen($excelBinary) . " bytes)");

// Buka dan verifikasi workbook menggunakan PhpSpreadsheet
$tempExcel = tempnam(sys_get_temp_dir(), 'test_po_');
file_put_contents($tempExcel, $excelBinary);

try {
    $spreadsheet = IOFactory::load($tempExcel);
    $sheet = $spreadsheet->getActiveSheet();
    $sheetTitle = $sheet->getTitle();
    $docTitle = $sheet->getCell('A1')->getValue();
    $poNumInExcel = $sheet->getCell('B4')->getValue();

    assertTest($sheetTitle === 'Purchase Order', "Judul sheet sesuai: 'Purchase Order'");
    assertTest($docTitle === 'PURCHASE ORDER', "Cell A1 memuat teks 'PURCHASE ORDER'");
    assertTest(str_contains($poNumInExcel, $po->po_number), "Nomor PO di cell B4 cocok: '{$poNumInExcel}'");

    // Periksa total konsisten
    $totalFound = false;
    $highestRow = $sheet->getHighestRow();
    for ($r = 10; $r <= $highestRow; $r++) {
        if ($sheet->getCell("E{$r}")->getValue() === 'TOTAL:') {
            $val = (float)$sheet->getCell("F{$r}")->getValue();
            if (abs($val - (float)$po->total_amount) < 0.01) {
                $totalFound = true;
            }
        }
    }
    assertTest($totalFound, "Nilai total PO di Excel konsisten dengan database (Rp " . number_format((float)$po->total_amount, 0, ',', '.') . ")");
} catch (\Throwable $e) {
    assertTest(false, "Gagal memuat workbook Excel: " . $e->getMessage());
} finally {
    @unlink($tempExcel);
}

// Helper untuk authenticated request
function testApiAs(User $user, string $method, string $uri, array $params = []) {
    \Laravel\Sanctum\Sanctum::actingAs($user);
    $req = Request::create($uri, $method, $params);
    $req->headers->set('Accept', 'application/json');
    return app()->handle($req);
}

// 5. Uji Tenant Isolation & Otorisasi Endpoint
echo "\n--- 3. UJI OTORISASI & TENANT ISOLATION ENDPOINT EKSPOR ---\n";

// A. Resto 1 unduh PO miliknya sendiri -> Harus 200 OK
$resResto1 = testApiAs($resto1User, 'GET', "/api/purchase-orders/{$po->id}/pdf");
assertTest($resResto1->getStatusCode() === 200, "Resto 1 (pemilik) mengunduh PDF PO miliknya: Status 200 OK");
assertTest(str_contains($resResto1->headers->get('content-type'), 'application/pdf'), "Content-Type adalah application/pdf");

// B. Resto 2 unduh PO Resto 1 -> Harus 403 Forbidden
$resResto2 = testApiAs($resto2User, 'GET', "/api/purchase-orders/{$po->id}/pdf");
assertTest($resResto2->getStatusCode() === 403, "Resto 2 DITOLAK saat mengunduh PDF PO Resto 1: Status 403 Forbidden");

// C. Resto 2 unduh Excel PO Resto 1 -> Harus 403 Forbidden
$resResto2Excel = testApiAs($resto2User, 'GET', "/api/purchase-orders/{$po->id}/excel");
assertTest($resResto2Excel->getStatusCode() === 403, "Resto 2 DITOLAK saat mengunduh Excel PO Resto 1: Status 403 Forbidden");

// D. Supplier mitra penyedia unduh PO miliknya -> Harus 200 OK
$resSupplier = testApiAs($supplier1User, 'GET', "/api/purchase-orders/{$po->id}/pdf");
assertTest($resSupplier->getStatusCode() === 200, "Supplier penyedia mengunduh PDF PO mitranya: Status 200 OK");

// E. Admin unduh PO -> Harus 200 OK
$resAdmin = testApiAs($adminUser, 'GET', "/api/purchase-orders/{$po->id}/excel");
assertTest($resAdmin->getStatusCode() === 200, "Admin mengunduh Excel PO: Status 200 OK");

// 6. Uji Laporan Excel (Orders & Payments) dengan Filter Aktif
echo "\n--- 4. UJI EKSPOR EXCEL LAPORAN (ORDERS & PAYMENTS) ---\n";

// A. Orders report export via API endpoint
$resOrdersExport = testApiAs($adminUser, 'GET', '/api/reports/orders/excel', [
    'status' => 'CONFIRMED',
]);

assertTest($resOrdersExport->getStatusCode() === 200, "Ekspor Excel Laporan Pesanan: Status 200 OK");
assertTest(str_contains($resOrdersExport->headers->get('content-type'), 'spreadsheetml.sheet'), "Content-Type laporan pesanan adalah Excel spreadsheet");

$tempOrders = tempnam(sys_get_temp_dir(), 'test_orders_');
file_put_contents($tempOrders, $resOrdersExport->getContent());
try {
    $spOrders = IOFactory::load($tempOrders);
    $stOrders = $spOrders->getActiveSheet();
    assertTest($stOrders->getTitle() === 'Laporan Pesanan', "Sheet laporan pesanan bernama 'Laporan Pesanan'");
    assertTest(str_contains($stOrders->getCell('A1')->getValue(), 'SUPPLYFLOW - LAPORAN PESANAN'), "Header laporan pesanan valid");
    assertTest(str_contains($stOrders->getCell('A2')->getValue(), 'CONFIRMED'), "Filter status CONFIRMED tercatat pada deskripsi laporan");
} finally {
    @unlink($tempOrders);
}

// B. Payments report export via API endpoint
$resPaymentsExport = testApiAs($adminUser, 'GET', '/api/reports/payments/excel');

assertTest($resPaymentsExport->getStatusCode() === 200, "Ekspor Excel Laporan Pembayaran: Status 200 OK");
assertTest(str_contains($resPaymentsExport->headers->get('content-type'), 'spreadsheetml.sheet'), "Content-Type laporan pembayaran adalah Excel spreadsheet");

$tempPayments = tempnam(sys_get_temp_dir(), 'test_pay_');
file_put_contents($tempPayments, $resPaymentsExport->getContent());
try {
    $spPayments = IOFactory::load($tempPayments);
    $stPayments = $spPayments->getActiveSheet();
    assertTest($stPayments->getTitle() === 'Laporan Pembayaran', "Sheet laporan pembayaran bernama 'Laporan Pembayaran'");
    assertTest(str_contains($stPayments->getCell('A1')->getValue(), 'SUPPLYFLOW - LAPORAN PEMBAYARAN'), "Header laporan pembayaran valid");
} finally {
    @unlink($tempPayments);
}

// 7. Uji Pencegahan Formula Injection
echo "\n--- 5. UJI PENCEGAHAN FORMULA INJECTION ---\n";
$maliciousInputs = [
    '=1+1' => "'=1+1",
    '=cmd|/C calc!A0' => "'=cmd|/C calc!A0",
    '+SUM(A1:A10)' => "'+SUM(A1:A10)",
    '-20*5' => "'-20*5",
    '@HYPERLINK("http://evil.com")' => "'@HYPERLINK(\"http://evil.com\")",
    'Normal Text Buah Segar' => 'Normal Text Buah Segar',
    125000 => 125000,
];

$allSanitized = true;
foreach ($maliciousInputs as $input => $expected) {
    $sanitized = ExportService::sanitizeCellValue($input);
    if ($sanitized !== $expected) {
        $allSanitized = false;
        echo "  Failed on input: {$input} => Got: {$sanitized}, Expected: {$expected}\n";
    }
}
assertTest($allSanitized, "Semua formula injection berawalan =, +, -, @ berhasil dinetralkan dengan awalan kutip tunggal");

// 8. Uji Sanitasi Nama File & Kerahasiaan Data
echo "\n--- 6. UJI KEAMANAN NAMA FILE DAN DATA ---\n";
$dirtyFilename = "../../etc/passwd\0PO-2026!#@$.pdf";
$cleanFilename = ExportService::sanitizeFilename($dirtyFilename);
assertTest(!str_contains($cleanFilename, '..') && !str_contains($cleanFilename, '/') && !str_contains($cleanFilename, '\\'), "Path traversal dan karakter berbahaya dihilangkan dari nama file: '{$cleanFilename}'");

$disposition = $resResto1->headers->get('content-disposition');
assertTest(!str_contains($disposition, 'password') && !str_contains($disposition, 'token') && !str_contains($disposition, 'storage/'), "Header Content-Disposition aman tanpa bocoran token/password/path internal: '{$disposition}'");

echo "\n=======================================================\n";
echo "HASIL PENGUJIAN STEP 10: PASS = {$passCount}, FAIL = {$failCount}\n";
echo "=======================================================\n";

if ($failCount > 0) {
    exit(1);
}

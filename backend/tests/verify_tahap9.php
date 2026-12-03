<?php
/**
 * SupplyFlow - Script Verifikasi Tahap 9: Laporan & Dokumen Ekspor
 *
 * Menguji:
 * 1. Syntax check ReportController, ReportService, ExportService
 * 2. KPI Metrics ReportService (total_orders, total_procurement_value, total_spend, total_restaurants)
 * 3. Route API Reports terdaftar di Laravel Router
 * 4. Isolasi Data Restoran (Restoran hanya melihat data pesanannya sendiri)
 * 5. Generasi PDF Purchase Order (Dompdf binary stream)
 * 6. Generasi Excel Purchase Order (PhpSpreadsheet binary stream)
 * 7. Template po_pdf.blade.php menggunakan CV WIRAGATI UTAMA
 * 8. Export Laporan Pesanan & Pembayaran Excel
 */

require_once __DIR__ . '/../vendor/autoload.php';
$app = require_once __DIR__ . '/../bootstrap/app.php';
$kernel = $app->make(Illuminate\Contracts\Console\Kernel::class);
$kernel->bootstrap();

use App\Models\User;
use App\Models\Restaurant;
use App\Models\PurchaseOrder;
use App\Models\Payment;
use App\Services\ReportService;
use App\Services\ExportService;
use Illuminate\Support\Facades\Route;

echo "========================================================\n";
echo "   VERIFIKASI TAHAP 9: LAPORAN & DOKUMEN EKSPOR        \n";
echo "========================================================\n\n";

$passed = 0;
$failed = 0;

function test_result(string $name, bool $success, string $detail = '') {
    global $passed, $failed;
    if ($success) {
        $passed++;
        echo " [PASS] $name\n";
        if ($detail) echo "        Detail: $detail\n";
    } else {
        $failed++;
        echo " [FAIL] $name\n";
        if ($detail) echo "        Detail: $detail\n";
    }
}

// ---------------------------------------------------------
// Tes 1: Syntax & Class Exists
// ---------------------------------------------------------
try {
    $c1 = class_exists(App\Http\Controllers\Api\ReportController::class);
    $c2 = class_exists(App\Services\ReportService::class);
    $c3 = class_exists(App\Services\ExportService::class);
    test_result("1. Class ReportController, ReportService, & ExportService tersedia", $c1 && $c2 && $c3);
} catch (\Throwable $e) {
    test_result("1. Class ReportController, ReportService, & ExportService tersedia", false, $e->getMessage());
}

// ---------------------------------------------------------
// Tes 2: Verifikasi Routes Laporan & Ekspor Terdaftar
// ---------------------------------------------------------
try {
    $routes = collect(Route::getRoutes()->getRoutes())->map(function ($r) {
        return $r->uri();
    })->toArray();

    $expectedRoutes = [
        'api/reports/summary',
        'api/reports/analytics',
        'api/reports/orders',
        'api/reports/orders/excel',
        'api/reports/payments',
        'api/reports/payments/excel',
        'api/reports/partners',
        'api/purchase-orders/{id}/pdf',
        'api/purchase-orders/{id}/excel',
    ];

    $allFound = true;
    $missing = [];
    foreach ($expectedRoutes as $er) {
        if (!in_array($er, $routes)) {
            $allFound = false;
            $missing[] = $er;
        }
    }

    test_result(
        "2. Semua Route API Laporan, Analitik, & Ekspor terdaftar",
        $allFound,
        $allFound ? "9/9 endpoint aktif" : "Missing: " . implode(', ', $missing)
    );
} catch (\Throwable $e) {
    test_result("2. Semua Route API Laporan, Analitik, & Ekspor terdaftar", false, $e->getMessage());
}

// ---------------------------------------------------------
// Tes 3: KPI Metrics ReportService
// ---------------------------------------------------------
try {
    $reportService = app(ReportService::class);
    $adminUser = User::whereHas('role', fn($q) => $q->where('name', 'ADMIN'))->first();
    
    if (!$adminUser) {
        test_result("3. KPI Metrics ReportService (Admin scope)", false, "Admin user tidak ditemukan");
    } else {
        $analytics = $reportService->getAnalyticsReport($adminUser);
        $kpi = $analytics['kpi'] ?? [];
        
        $hasRequiredKpi = isset($kpi['total_orders']) 
            && isset($kpi['total_procurement_value']) 
            && isset($kpi['total_spend'])
            && isset($kpi['total_restaurants'])
            && $kpi['total_restaurants'] > 0;

        test_result(
            "3. KPI Metrics ReportService (Admin scope)",
            $hasRequiredKpi,
            "total_orders: " . ($kpi['total_orders'] ?? 0) . 
            ", total_spend: Rp " . number_format($kpi['total_spend'] ?? 0, 0, ',', '.') . 
            ", total_restaurants: " . ($kpi['total_restaurants'] ?? 0)
        );
    }
} catch (\Throwable $e) {
    test_result("3. KPI Metrics ReportService (Admin scope)", false, $e->getMessage());
}

// ---------------------------------------------------------
// Tes 4: Isolasi Data Laporan Sisi Restoran
// ---------------------------------------------------------
try {
    $restaurantUser = User::whereHas('role', fn($q) => $q->where('name', 'RESTAURANT'))->first();
    
    if (!$restaurantUser) {
        test_result("4. Isolasi Data Laporan Sisi Restoran", false, "User restoran tidak ditemukan");
    } else {
        $restSummary = $reportService->getSummaryReport($restaurantUser);
        $restOrders = $reportService->getAllOrdersForExport($restaurantUser);
        
        $userRestId = $restaurantUser->restaurant?->id;
        $allBelongToRest = true;
        foreach ($restOrders as $o) {
            if ($userRestId && $o->restaurant_id != $userRestId) {
                $allBelongToRest = false;
                break;
            }
        }
        
        test_result(
            "4. Isolasi Data Laporan Sisi Restoran",
            $allBelongToRest,
            "Semua " . count($restOrders) . " record pesanan dalam laporan milik restoran_id: " . ($userRestId ?? 'N/A')
        );
    }
} catch (\Throwable $e) {
    test_result("4. Isolasi Data Laporan Sisi Restoran", false, $e->getMessage());
}

// ---------------------------------------------------------
// Tes 5: Template PDF PO mengandung CV WIRAGATI UTAMA
// ---------------------------------------------------------
try {
    $bladeContent = file_get_contents(resource_path('views/exports/po_pdf.blade.php'));
    $hasWiragati = strpos($bladeContent, 'CV WIRAGATI UTAMA') !== false;
    $hasPemasokAdmin = strpos($bladeContent, 'Pemasok (Admin)') !== false;

    test_result(
        "5. Template PDF PO menggunakan identitas CV WIRAGATI UTAMA & Pemasok (Admin)",
        $hasWiragati && $hasPemasokAdmin,
        "Identitas supplier konsisten dengan model bisnis 2-role"
    );
} catch (\Throwable $e) {
    test_result("5. Template PDF PO menggunakan identitas CV WIRAGATI UTAMA", false, $e->getMessage());
}

// ---------------------------------------------------------
// Tes 6: Generasi Dokumen PDF Purchase Order (Binary Output)
// ---------------------------------------------------------
$testPo = null;
try {
    $testPo = PurchaseOrder::with(['restaurant', 'items.supplierProduct.product'])->latest()->first();
    
    if (!$testPo) {
        test_result("6. Generasi PDF Purchase Order", false, "Tidak ada data PO untuk diuji");
    } else {
        $exportService = app(ExportService::class);
        $pdfOutput = $exportService->generatePurchaseOrderPdf($testPo);
        
        // Cek header PDF (%PDF-)
        $isPdf = str_starts_with($pdfOutput, '%PDF-');
        $sizeBytes = strlen($pdfOutput);
        
        test_result(
            "6. Generasi PDF Purchase Order (Dompdf stream)",
            $isPdf && $sizeBytes > 1000,
            "Valid PDF header (%PDF-), ukuran file: " . number_format($sizeBytes) . " bytes"
        );
    }
} catch (\Throwable $e) {
    test_result("6. Generasi PDF Purchase Order", false, $e->getMessage());
}

// ---------------------------------------------------------
// Tes 7: Generasi Dokumen Excel Purchase Order (Spreadsheet Output)
// ---------------------------------------------------------
try {
    if (!$testPo) {
        test_result("7. Generasi Excel Purchase Order", false, "Tidak ada data PO untuk diuji");
    } else {
        $exportService = app(ExportService::class);
        $excelOutput = $exportService->generatePurchaseOrderExcel($testPo);
        
        // Excel XLSX adalah ZIP format (header PK\x03\x04)
        $isZip = str_starts_with($excelOutput, "PK\x03\x04");
        $sizeBytes = strlen($excelOutput);
        
        test_result(
            "7. Generasi Excel Purchase Order (PhpSpreadsheet stream)",
            $isZip && $sizeBytes > 1000,
            "Valid XLSX ZIP header, ukuran file: " . number_format($sizeBytes) . " bytes"
        );
    }
} catch (\Throwable $e) {
    test_result("7. Generasi Excel Purchase Order", false, $e->getMessage());
}

// ---------------------------------------------------------
// Tes 8: Generasi Export Laporan Pesanan & Pembayaran Excel
// ---------------------------------------------------------
try {
    $exportService = app(ExportService::class);
    $adminUser = User::whereHas('role', fn($q) => $q->where('name', 'ADMIN'))->first();
    
    $orders = $reportService->getAllOrdersForExport($adminUser);
    $payments = $reportService->getAllPaymentsForExport($adminUser);
    
    $orderExcel = $exportService->generateOrdersReportExcel($orders, ['start_date' => null]);
    $paymentExcel = $exportService->generatePaymentsReportExcel($payments, ['start_date' => null]);
    
    $validOrder = str_starts_with($orderExcel, "PK\x03\x04");
    $validPayment = str_starts_with($paymentExcel, "PK\x03\x04");
    
    test_result(
        "8. Generasi Export Laporan Pesanan & Pembayaran Excel",
        $validOrder && $validPayment,
        "Order Excel: " . strlen($orderExcel) . " bytes, Payment Excel: " . strlen($paymentExcel) . " bytes"
    );
} catch (\Throwable $e) {
    test_result("8. Generasi Export Laporan Pesanan & Pembayaran Excel", false, $e->getMessage());
}

// ---------------------------------------------------------
// Tes 9: Keamanan Sanitasi Formula Injection di Excel Export
// ---------------------------------------------------------
try {
    $sanitizedEq = ExportService::sanitizeCellValue('=CMD|"/C calc"!A0');
    $sanitizedPlus = ExportService::sanitizeCellValue('+12345');
    $sanitizedNormal = ExportService::sanitizeCellValue('Normal Text');
    
    $safe = str_starts_with($sanitizedEq, "'=") 
        && str_starts_with($sanitizedPlus, "'+") 
        && $sanitizedNormal === 'Normal Text';

    test_result(
        "9. Proteksi Keamanan Spreadsheet Formula Injection",
        $safe,
        "Payload formula injection di-escape dengan tanda petik tunggal"
    );
} catch (\Throwable $e) {
    test_result("9. Proteksi Keamanan Spreadsheet Formula Injection", false, $e->getMessage());
}

// ---------------------------------------------------------
// Rekapitulasi
// ---------------------------------------------------------
echo "\n========================================================\n";
echo "   REKAPITULASI HASIL VERIFIKASI TAHAP 9               \n";
echo "========================================================\n";
echo " TOTAL TES : " . ($passed + $failed) . "\n";
echo " LULUS     : $passed\n";
echo " GAGAL     : $failed\n";
echo " STATUS    : " . ($failed === 0 ? "SEMUA TES TAHAP 9 LULUS (100% SUKSES)!" : "ADA TES GAGAL") . "\n";
echo "========================================================\n";

exit($failed === 0 ? 0 : 1);

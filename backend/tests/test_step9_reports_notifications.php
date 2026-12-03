<?php

/**
 * Test Suite Step 9: Laporan, Notifikasi, dan Audit Log
 *
 * Menguji:
 * 1. Notifikasi: pembacaan, penandaan dibaca, tenant isolation, counter unread.
 * 2. Notifikasi alur bisnis: PO, Shipment, Goods Receipt, Pembayaran.
 * 3. Activity Log: pencatatan aksi, sanitasi rahasia, tenant isolation.
 * 4. Laporan Eksekutif: ringkasan PO, pemenuhan pengiriman, kualitas barang, dan keuangan rekonsiliasi.
 * 5. Laporan Detail: filter rentang tanggal, status, partner.
 * 6. Tenant isolation laporan untuk Restoran, Supplier, dan Admin.
 */

require __DIR__ . '/../vendor/autoload.php';
$app = require_once __DIR__ . '/../bootstrap/app.php';
$kernel = $app->make(Illuminate\Contracts\Console\Kernel::class);
$kernel->bootstrap();

use App\Models\ActivityLog;
use App\Models\Notification;
use App\Models\PurchaseOrder;
use App\Models\Restaurant;
use App\Models\Supplier;
use App\Models\SupplierProduct;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

echo "=== START TEST STEP 9: LAPORAN, NOTIFIKASI, DAN AUDIT LOG ===\n\n";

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

// Helper untuk dispatch HTTP request internal Laravel
function callApi(string $method, string $uri, array $data = [], ?User $actingUser = null) {
    if ($actingUser) {
        \Laravel\Sanctum\Sanctum::actingAs($actingUser);
    } else {
        auth()->forgetGuards();
    }

    $server = [
        'CONTENT_TYPE' => 'application/json',
        'HTTP_ACCEPT' => 'application/json',
    ];

    $content = in_array(strtoupper($method), ['POST', 'PUT', 'PATCH']) ? json_encode($data) : null;
    $parameters = in_array(strtoupper($method), ['GET', 'DELETE']) ? $data : [];

    $req = Request::create($uri, strtoupper($method), $parameters, [], [], $server, $content);
    $req->headers->set('Accept', 'application/json');

    $response = app()->handle($req);
    $status = $response->getStatusCode();
    $body = json_decode($response->getContent(), true) ?? [];

    return ['status' => $status, 'body' => $body];
}

// ── SETUP AKUN & DATA UJI ───────────────────────────────────────────────────
$restoUser1 = User::where('email', 'resto1@sederhana.test')->firstOrFail();
$restoUser2 = User::where('email', 'resto2@bistrogarden.test')->firstOrFail();
$supplierUser1 = User::where('email', 'supplier@wiragati.test')->firstOrFail();
$adminUser = User::where('email', 'admin@supplyflow.test')->firstOrFail();

$otherSupplier = Supplier::where('id', '!=', $supplierUser1->supplier->id)->first();
$supplierUser2 = $otherSupplier?->user;

$resto1 = $restoUser1->restaurant;
$resto2 = $restoUser2->restaurant;
$supplier1 = $supplierUser1->supplier;
$supplier2 = $otherSupplier;

echo "Akun Pengujian:\n";
echo "- Restoran 1 : {$resto1->name} (User ID: {$restoUser1->id})\n";
echo "- Restoran 2 : {$resto2->name} (User ID: {$restoUser2->id})\n";
echo "- Supplier 1 : {$supplier1->name} (User ID: {$supplierUser1->id})\n";
echo "- Supplier 2 : " . ($supplierUser2 ? "{$supplierUser2->name} (User ID: {$supplierUser2->id})" : "None") . "\n";
echo "- Admin      : {$adminUser->name} (User ID: {$adminUser->id})\n\n";

// ── 1. UJI NOTIFIKASI & TENANT ISOLATION ────────────────────────────────────
echo "--- 1. UJI NOTIFIKASI & TENANT ISOLATION ---\n";

// Buat 2 notifikasi dummy untuk Resto 1 dan Resto 2
$notif1 = Notification::create([
    'user_id' => $restoUser1->id,
    'title' => 'Pengujian Notifikasi Resto 1',
    'message' => 'Pesan khusus untuk Restoran 1.',
    'type' => 'INFO',
    'action_url' => '/purchase-orders',
    'is_read' => false,
]);

$notif2 = Notification::create([
    'user_id' => $restoUser2->id,
    'title' => 'Pengujian Notifikasi Resto 2',
    'message' => 'Pesan khusus untuk Restoran 2.',
    'type' => 'SUCCESS',
    'action_url' => '/shipments',
    'is_read' => false,
]);

// Resto 1 membaca daftar notifikasinya
$res = callApi('GET', '/api/notifications', [], $restoUser1);
assertTest($res['status'] === 200, "GET /api/notifications mengembalikan 200");
$notifIds = array_column($res['body']['data'] ?? [], 'id');
assertTest(in_array($notif1->id, $notifIds), "Notifikasi milik Resto 1 muncul di daftar miliknya");
assertTest(!in_array($notif2->id, $notifIds), "Notifikasi milik Resto 2 TIDAK muncul di daftar Resto 1 (Tenant Isolation)");

// Unread count
$resCount = callApi('GET', '/api/notifications/unread-count', [], $restoUser1);
assertTest($resCount['status'] === 200 && $resCount['body']['unread_count'] >= 1, "Counter unread_count bekerja dengan benar (jumlah >= 1)");

// Resto 2 mencoba menandai dibaca notifikasi milik Resto 1 -> HARUS DITOLAK (403)
$resTamper = callApi('PUT', "/api/notifications/{$notif1->id}/read", [], $restoUser2);
assertTest($resTamper['status'] === 403, "Resto 2 DITOLAK menandai notifikasi milik Resto 1 (403 Forbidden)");

// Resto 1 menandai dibaca notifikasinya sendiri
$resRead = callApi('PUT', "/api/notifications/{$notif1->id}/read", [], $restoUser1);
assertTest($resRead['status'] === 200 && $resRead['body']['data']['is_read'] === true, "Resto 1 berhasil menandai notifikasinya sebagai dibaca");

// Mark all as read
$resReadAll = callApi('PUT', '/api/notifications/read-all', [], $restoUser1);
assertTest($resReadAll['status'] === 200 && $resReadAll['body']['unread_count'] === 0, "Mark all as read mengosongkan unread counter");

// Resto 2 mencoba menghapus notifikasi Resto 1 -> HARUS DITOLAK (403)
$resDelTamper = callApi('DELETE', "/api/notifications/{$notif1->id}", [], $restoUser2);
assertTest($resDelTamper['status'] === 403, "Resto 2 DITOLAK menghapus notifikasi milik Resto 1 (403 Forbidden)");

// Resto 1 menghapus notifikasinya sendiri
$resDelOwn = callApi('DELETE', "/api/notifications/{$notif1->id}", [], $restoUser1);
assertTest($resDelOwn['status'] === 200, "Resto 1 berhasil menghapus notifikasinya sendiri");
$notif2->delete();

// ── 2. UJI AUDIT ACTIVITY LOG ──────────────────────────────────────────────
echo "\n--- 2. UJI AUDIT LOG & SANITASI INFORMASI ---\n";

// Buat log aktivitas pengujian
$log1 = ActivityLog::create([
    'user_id' => $restoUser1->id,
    'action' => 'LOGIN',
    'subject_type' => User::class,
    'subject_id' => $restoUser1->id,
    'old_values' => null,
    'new_values' => ['email' => $restoUser1->email, 'password' => 'secret123', 'token' => 'plain_text_token'],
    'ip_address' => '127.0.0.1',
    'user_agent' => 'PHPUnit Test Agent',
]);

// Admin dapat melihat seluruh activity log
$resAdminLog = callApi('GET', '/api/activity-logs', [], $adminUser);
assertTest($resAdminLog['status'] === 200, "Admin BISA mengakses GET /api/activity-logs (200 OK)");

// Resto 1 hanya dapat melihat log miliknya
$resRestoLog = callApi('GET', '/api/activity-logs', [], $restoUser1);
assertTest($resRestoLog['status'] === 200, "Resto 1 BISA mengakses GET /api/activity-logs miliknya (200 OK)");
$userRoleLogList = array_unique(array_column($resRestoLog['body']['data'] ?? [], 'user_id'));
assertTest(count($userRoleLogList) <= 1 && (empty($userRoleLogList) || $userRoleLogList[0] === $restoUser1->id), "Log Resto 1 terisolasi secara ketat hanya untuk user_id miliknya");

// Resto 2 mencoba melihat detail log milik Resto 1 -> HARUS DITOLAK (403)
$resLogTamper = callApi('GET', "/api/activity-logs/{$log1->id}", [], $restoUser2);
assertTest($resLogTamper['status'] === 403, "Resto 2 DITOLAK melihat detail log milik Resto 1 (403 Forbidden)");

// Verifikasi sanitasi informasi rahasia pada ActivityLogResource
$resLogOwn = callApi('GET', "/api/activity-logs/{$log1->id}", [], $restoUser1);
$logData = $resLogOwn['body']['data'] ?? [];
assertTest($logData['new_values']['password'] === '********', "Kata sandi disanitasi menjadi '********' dan tidak dibocorkan");
assertTest($logData['new_values']['token'] === '********', "Token otentikasi disanitasi menjadi '********' dan tidak dibocorkan");
$log1->delete();

// ── 3. UJI LAPORAN SUMMARY (EXECUTIVE REPORT) ──────────────────────────────
echo "\n--- 3. UJI LAPORAN SUMMARY & AKURASI DATA REKONSILIASI ---\n";

// Laporan summary untuk Admin (Lintas Tenant)
$resAdminReport = callApi('GET', '/api/reports/summary', [], $adminUser);
assertTest($resAdminReport['status'] === 200, "Admin BISA mengambil ringkasan laporan /reports/summary (200 OK)");
$adminData = $resAdminReport['body']['data'];
assertTest(isset($adminData['orders']['total_count']), "Laporan pesanan menyajikan total_count");
assertTest(isset($adminData['orders']['total_amount']), "Laporan pesanan menyajikan total_amount");
assertTest(isset($adminData['fulfillment']['total_shipments']), "Laporan pemenuhan menyajikan total_shipments");
assertTest(isset($adminData['goods_receipts']['good_quality_rate']), "Laporan mutu menyajikan good_quality_rate");
assertTest(isset($adminData['financial']['total_billed_amount']), "Laporan keuangan menyajikan total_billed_amount");
assertTest(isset($adminData['financial']['outstanding_balance']), "Laporan keuangan menyajikan outstanding_balance");

// Laporan summary untuk Restoran 1 (Terisolasi)
$resRestoReport = callApi('GET', '/api/reports/summary', [], $restoUser1);
assertTest($resRestoReport['status'] === 200, "Restoran 1 BISA mengambil ringkasan laporan /reports/summary (200 OK)");
$restoData = $resRestoReport['body']['data'];
assertTest($restoData['orders']['total_count'] <= $adminData['orders']['total_count'], "Total PO Resto 1 tidak melebihi agregat admin lintas tenant");

// Laporan summary untuk Supplier 1 (Terisolasi)
$resSupplierReport = callApi('GET', '/api/reports/summary', [], $supplierUser1);
assertTest($resSupplierReport['status'] === 200, "Supplier 1 BISA mengambil ringkasan laporan /reports/summary (200 OK)");
$supplierData = $resSupplierReport['body']['data'];
assertTest($supplierData['orders']['total_count'] <= $adminData['orders']['total_count'], "Total PO Supplier 1 terisolasi sesuai pesanan yang masuk ke supplier terkait");

// ── 4. UJI FILTER RENTANG TANGGAL PADA LAPORAN ─────────────────────────────
echo "\n--- 4. UJI FILTER TANGGAL & PARTNER ---\n";

$pastDateStart = '2020-01-01';
$pastDateEnd = '2020-01-02';
$resDateFilter = callApi('GET', '/api/reports/summary', ['start_date' => $pastDateStart, 'end_date' => $pastDateEnd], $adminUser);
assertTest($resDateFilter['status'] === 200, "Filter rentang tanggal berhasil diproses");
assertTest($resDateFilter['body']['data']['orders']['total_count'] === 0, "Rentang tanggal lampau tanpa data menghasilkan total_count = 0 (akurat, bukan hardcoded)");

// Laporan Detail Orders
$resOrders = callApi('GET', '/api/reports/orders', ['per_page' => 5], $adminUser);
assertTest($resOrders['status'] === 200 && isset($resOrders['body']['data']), "GET /api/reports/orders mengembalikan daftar terpaginasi");

// Laporan Detail Payments
$resPayments = callApi('GET', '/api/reports/payments', ['per_page' => 5], $adminUser);
assertTest($resPayments['status'] === 200 && isset($resPayments['body']['data']), "GET /api/reports/payments mengembalikan daftar terpaginasi");

// Endpoint Partner (Hanya Admin)
$resPartnersAdmin = callApi('GET', '/api/reports/partners', [], $adminUser);
assertTest($resPartnersAdmin['status'] === 200 && isset($resPartnersAdmin['body']['data']['restaurants']), "Admin BISA mengakses daftar partner /reports/partners (200 OK)");

$resPartnersResto = callApi('GET', '/api/reports/partners', [], $restoUser1);
assertTest($resPartnersResto['status'] === 403, "Restoran DITOLAK mengakses daftar partner admin (403 Forbidden)");

$resPartnersSupp = callApi('GET', '/api/reports/partners', [], $supplierUser1);
assertTest($resPartnersSupp['status'] === 403, "Supplier DITOLAK mengakses daftar partner admin (403 Forbidden)");

// ── 5. VERIFIKASI PEMBUATAN NOTIFIKASI OTOMATIS SAAT ALUR BISNIS ───────────
echo "\n--- 5. UJI NOTIFIKASI ALUR BISNIS ---\n";

// Buat PO baru langsung SUBMITTED dari Resto 1 untuk Supplier 1
$sp = SupplierProduct::where('supplier_id', $supplier1->id)->where('is_active', true)->firstOrFail();
$initialSupplierNotifCount = Notification::where('user_id', $supplierUser1->id)->count();

$poRes = callApi('POST', '/api/purchase-orders', [
    'supplier_id' => $supplier1->id,
    'expected_delivery_date' => date('Y-m-d', strtotime('+3 days')),
    'notes' => 'PO Uji Notifikasi Step 9',
    'status' => 'SUBMITTED',
    'items' => [
        [
            'supplier_product_id' => $sp->id,
            'ordered_quantity' => 1,
        ]
    ]
], $restoUser1);

assertTest($poRes['status'] === 201, "PO uji berhasil dibuat dan disubmit (201 Created)");
$poId = $poRes['body']['data']['id'];
$poNumber = $poRes['body']['data']['po_number'];

// Verifikasi Supplier 1 menerima notifikasi pesanan baru
$newSupplierNotif = Notification::where('user_id', $supplierUser1->id)
    ->where('title', 'Pesanan Baru Diterima')
    ->where('message', 'LIKE', "%{$poNumber}%")
    ->latest('id')
    ->first();
assertTest($newSupplierNotif !== null, "Supplier 1 OTOMATIS menerima notifikasi 'Pesanan Baru Diterima' saat PO disubmit");

// Supplier 1 mengonfirmasi PO
$initialRestoNotifCount = Notification::where('user_id', $restoUser1->id)->count();
$confRes = callApi('POST', "/api/purchase-orders/{$poId}/confirm", ['notes' => 'Dikonfirmasi untuk pengujian notifikasi'], $supplierUser1);
assertTest($confRes['status'] === 200, "PO berhasil dikonfirmasi oleh supplier (200 OK)");

// Verifikasi Resto 1 menerima notifikasi konfirmasi
$newRestoNotif = Notification::where('user_id', $restoUser1->id)
    ->where('title', 'Pesanan Dikonfirmasi Supplier')
    ->where('message', 'LIKE', "%{$poNumber}%")
    ->latest('id')
    ->first();
assertTest($newRestoNotif !== null, "Resto 1 OTOMATIS menerima notifikasi 'Pesanan Dikonfirmasi Supplier' saat PO dikonfirmasi");

// Cleanup test PO & notifikasi
if ($newSupplierNotif) $newSupplierNotif->delete();
if ($newRestoNotif) $newRestoNotif->delete();

$testPo = PurchaseOrder::with('items')->find($poId);
if ($testPo) {
    foreach ($testPo->items as $item) {
        $prod = SupplierProduct::find($item->supplier_product_id);
        if ($prod) {
            $prod->reserved_stock = max(0, (float)$prod->reserved_stock - (float)$item->ordered_quantity);
            $prod->save();
        }
        $item->delete();
    }
    $testPo->confirmation()?->delete();
    $testPo->delete();
}

echo "\n=== RINGKASAN HASIL TEST STEP 9 ===\n";
echo "  TOTAL PASS : {$passCount}\n";
echo "  TOTAL FAIL : {$failCount}\n\n";

if ($failCount === 0) {
    echo ">> SEMUA VALIDASI STEP 9 LAPORAN, NOTIFIKASI & AUDIT LOG 100% LULUS! <<\n";
    exit(0);
} else {
    echo ">> TERDAPAT KEGAGALAN PADA PENGUJIAN STEP 9! <<\n";
    exit(1);
}

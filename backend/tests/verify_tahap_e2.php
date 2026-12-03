<?php
/**
 * SupplyFlow - Script Verifikasi Tahap E2
 * Menu Pengaturan (Profil, Keamanan, Data Restoran, Data Perusahaan)
 */

require_once __DIR__ . '/../vendor/autoload.php';
$app = require_once __DIR__ . '/../bootstrap/app.php';
$kernel = $app->make(Illuminate\Contracts\Console\Kernel::class);
$kernel->bootstrap();

use App\Http\Controllers\Api\SettingsController;
use App\Http\Middleware\CheckRole;
use App\Models\ActivityLog;
use App\Models\PurchaseOrder;
use App\Models\Restaurant;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

echo "========================================================\n";
echo "   VERIFIKASI TAHAP E2: MENU PENGATURAN                 \n";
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

$controller = app(SettingsController::class);
$roleMiddleware = app(CheckRole::class);

$adminUser = User::whereHas('role', fn($q) => $q->where('name', 'ADMIN'))->first();
$restUsers = User::with('restaurant')->whereHas('role', fn($q) => $q->where('name', 'RESTAURANT'))->take(2)->get();
$restA = $restUsers[0] ?? null;
$restB = $restUsers[1] ?? null;
$company = Supplier::orderBy('id')->first();

if (!$adminUser || !$restA || !$restB || !$company) {
    die("Data user/restoran/perusahaan tidak lengkap untuk pengujian.\n");
}

$origRestAName = $restA->name;
$origRestAPhone = $restA->phone_number;
$origRestAEmail = $restA->email;
$origRestAPwd = $restA->password;
$origRestARestoName = $restA->restaurant->name;
$origRestBRestoName = $restB->restaurant->name;
$origCompanyName = $company->name;

try {
    // 1. Ubah profil berhasil (email tidak berubah)
    $reqProf = Request::create('/api/settings/profile', 'PUT', [
        'name' => 'Nama Uji E2',
        'phone_number' => '081999888777',
        'email' => 'hacker@evil.com',
    ]);
    $reqProf->setUserResolver(fn() => $restA);
    $resProf = $controller->updateProfile($reqProf);
    $restA->refresh();
    $profOk = $resProf->getStatusCode() === 200
        && $restA->name === 'Nama Uji E2'
        && $restA->phone_number === '081999888777'
        && $restA->email === $origRestAEmail;
    test_result("1. Ubah profil berhasil & email tetap tidak berubah", $profOk, "Name: {$restA->name}");

    // 2. Kata sandi lama salah ditolak
    $wrongPwdRejected = false;
    try {
        $reqWrong = Request::create('/api/settings/password', 'PUT', [
            'current_password' => 'salah_password',
            'password' => 'baru123456',
            'password_confirmation' => 'baru123456',
        ]);
        $reqWrong->setUserResolver(fn() => $restA);
        $controller->updatePassword($reqWrong);
    } catch (ValidationException $e) {
        $wrongPwdRejected = isset($e->errors()['current_password']);
    }
    test_result("2. Kata sandi lama salah ditolak (422)", $wrongPwdRejected);

    // 3. Kata sandi pendek (<8 karakter) ditolak
    $shortPwdRejected = false;
    try {
        $reqShort = Request::create('/api/settings/password', 'PUT', [
            'current_password' => 'password',
            'password' => '12345',
            'password_confirmation' => '12345',
        ]);
        $reqShort->setUserResolver(fn() => $restA);
        $controller->updatePassword($reqShort);
    } catch (ValidationException $e) {
        $shortPwdRejected = isset($e->errors()['password']);
    }
    test_result("3. Kata sandi pendek (<8 karakter) ditolak (422)", $shortPwdRejected);

    // 4. Restoran mendapat 403 ke endpoint Data Perusahaan
    $reqCompDenied = Request::create('/api/settings/company', 'PUT', [
        'name' => 'PT Bajakan',
        'address' => 'Jl. X',
        'phone_number' => '021',
    ]);
    $reqCompDenied->setUserResolver(fn() => $restA);
    $resCompDenied = $roleMiddleware->handle($reqCompDenied, fn() => response()->json(['ok' => true]), 'ADMIN');
    test_result("4. Restoran mendapat 403 ke endpoint Data Perusahaan", $resCompDenied->getStatusCode() === 403);

    // 5. Restoran A tidak bisa mengubah data restoran B
    $reqRestIso = Request::create('/api/settings/restaurant', 'PUT', [
        'restaurant_id' => $restB->restaurant->id,
        'id' => $restB->restaurant->id,
        'name' => 'Restoran A Diperbarui',
        'contact_person' => 'PIC A',
        'pic_position' => 'Owner',
        'address' => 'Jl. Baru A',
        'city' => 'Jakarta',
        'phone_number' => '021111222',
    ]);
    $reqRestIso->setUserResolver(fn() => $restA);
    $controller->updateRestaurant($reqRestIso);
    $restA->restaurant->refresh();
    $restB->restaurant->refresh();
    $isoOk = $restA->restaurant->name === 'Restoran A Diperbarui'
        && $restB->restaurant->name === $origRestBRestoName;
    test_result("5. Restoran A tidak bisa mengubah data restoran B", $isoOk, "Resto B tetap: {$restB->restaurant->name}");

    // 6. Nama perusahaan baru muncul di PDF Purchase Order
    $reqComp = Request::create('/api/settings/company', 'PUT', [
        'name' => 'PT Wiragati Utama Uji',
        'address' => $company->address,
        'city' => $company->city,
        'phone_number' => $company->phone_number,
    ]);
    $reqComp->setUserResolver(fn() => $adminUser);
    $controller->updateCompany($reqComp);

    $po = PurchaseOrder::with(['restaurant', 'supplier', 'items'])->first();
    $pdfContainsNewName = false;
    if ($po) {
        $html = view('exports.po_pdf', ['po' => $po])->render();
        $pdfContainsNewName = str_contains($html, 'PT Wiragati Utama Uji');
    }
    test_result("6. Nama perusahaan baru muncul di template PDF Purchase Order", $pdfContainsNewName);

} finally {
    // Restore original data
    $restA->update([
        'name' => $origRestAName,
        'phone_number' => $origRestAPhone,
        'password' => $origRestAPwd,
    ]);
    $restA->restaurant->update(['name' => $origRestARestoName]);
    $company->update(['name' => $origCompanyName]);
}

echo "\n========================================================\n";
echo " TOTAL TES : " . ($passed + $failed) . "\n";
echo " LULUS     : $passed\n";
echo " GAGAL     : $failed\n";
echo "========================================================\n";
exit($failed > 0 ? 1 : 0);


<?php
/**
 * SupplyFlow - Script Verifikasi Tahap 7A
 * Pendaftaran Restoran (Verifikasi Admin) & Lupa Password
 */

require_once __DIR__ . '/../vendor/autoload.php';
$app = require_once __DIR__ . '/../bootstrap/app.php';
$kernel = $app->make(Illuminate\Contracts\Console\Kernel::class);
$kernel->bootstrap();

use App\Http\Controllers\Api\AdminRegistrationController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Middleware\CheckRole;
use App\Models\ActivityLog;
use App\Models\Notification;
use App\Models\Restaurant;
use App\Models\User;
use App\Services\AuthService;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

echo "========================================================\n";
echo "   VERIFIKASI TAHAP 7A: PENDAFTARAN & LUPA PASSWORD     \n";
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

$authController = app(AuthController::class);
$authService = app(AuthService::class);
$regController = app(AdminRegistrationController::class);
$roleMiddleware = app(CheckRole::class);

$adminUser = User::whereHas('role', fn($q) => $q->where('name', 'ADMIN'))->first();
$restUser = User::whereHas('role', fn($q) => $q->where('name', 'RESTAURANT'))->first();
if (!$adminUser || !$restUser) {
    die("Admin atau Restaurant user tidak ditemukan.\n");
}

$testEmail = 'test_daftar_' . time() . '@restotest.com';
$createdUserId = null;

try {
    // ---------------------------------------------------------
    // Tes 1: Daftar dengan data lengkap berhasil & role tidak bisa diubah
    // ---------------------------------------------------------
    $reqReg = Request::create('/api/auth/register', 'POST', [
        'restaurant_name' => 'Warung Uji 7A',
        'business_type' => 'restoran',
        'address' => 'Jl. Merdeka No. 99',
        'city' => 'Bandung',
        'pic_name' => 'Ani Wijaya',
        'pic_position' => 'Owner',
        'phone_number' => '081234567890',
        'email' => $testEmail,
        'password' => 'secret1234',
        'password_confirmation' => 'secret1234',
        'role' => 'ADMIN', // Attempt role injection
        'role_id' => 1,
    ]);
    $resReg = $authController->register($reqReg);
    $newUser = User::with(['role', 'restaurant'])->where('email', $testEmail)->first();
    $createdUserId = $newUser?->id;

    $regOk = $resReg->getStatusCode() === 201
        && $newUser !== null
        && $newUser->account_status === 'PENDING'
        && $newUser->is_active === false;
    $roleProtected = $newUser?->role?->name === 'RESTAURANT';

    test_result("1. Daftar dengan data lengkap berhasil (status PENDING)", $regOk, "Email: {$testEmail}");
    test_result("2. Role tidak bisa diubah lewat form (tetap RESTAURANT)", $roleProtected, "Role: " . ($newUser?->role?->name ?? 'none'));

    // ---------------------------------------------------------
    // Tes 3: Kolom wajib kosong ditolak
    // ---------------------------------------------------------
    $emptyRejected = false;
    try {
        $reqEmpty = Request::create('/api/auth/register', 'POST', [
            'email' => 'kosong_' . time() . '@test.com',
        ]);
        $authController->register($reqEmpty);
    } catch (ValidationException $e) {
        $emptyRejected = true;
    }
    test_result("3. Kolom wajib kosong ditolak (422)", $emptyRejected);

    // ---------------------------------------------------------
    // Tes 4: Email duplikat ditolak
    // ---------------------------------------------------------
    $dupRejected = false;
    try {
        $reqDup = Request::create('/api/auth/register', 'POST', [
            'restaurant_name' => 'Warung Duplikat',
            'business_type' => 'restoran',
            'address' => 'Jl. Test',
            'city' => 'Jakarta',
            'pic_name' => 'Budi',
            'pic_position' => 'Owner',
            'phone_number' => '081234567891',
            'email' => $testEmail,
            'password' => 'secret1234',
            'password_confirmation' => 'secret1234',
        ]);
        $authController->register($reqDup);
    } catch (ValidationException $e) {
        $dupRejected = isset($e->errors()['email']);
    }
    test_result("4. Email duplikat ditolak", $dupRejected);

    // ---------------------------------------------------------
    // Tes 5: Akun PENDING tidak bisa login & tidak dapat reset password
    // ---------------------------------------------------------
    $pendingBlocked = false;
    $pendingMsg = '';
    try {
        $authService->login($testEmail, 'secret1234');
    } catch (ValidationException $e) {
        $pendingBlocked = true;
        $pendingMsg = $e->errors()['email'][0] ?? '';
    }
    $reqForgotPending = Request::create('/api/auth/forgot-password', 'POST', ['email' => $testEmail]);
    $authController->forgotPassword($reqForgotPending);
    $noResetForPending = !DB::table('password_reset_tokens')->where('email', $testEmail)->exists();

    test_result(
        "5. Akun PENDING tidak bisa login & tidak mendapat token reset",
        $pendingBlocked && str_contains($pendingMsg, 'menunggu persetujuan Admin') && $noResetForPending,
        "Pesan: {$pendingMsg}"
    );

    // ---------------------------------------------------------
    // Tes 6: Tolak tanpa alasan ditolak
    // ---------------------------------------------------------
    $rejectNoReasonFail = false;
    try {
        $reqRejectEmpty = Request::create("/api/admin/registrations/{$createdUserId}/reject", 'POST', []);
        $reqRejectEmpty->setUserResolver(fn() => $adminUser);
        $regController->reject($createdUserId, $reqRejectEmpty);
    } catch (ValidationException $e) {
        $rejectNoReasonFail = isset($e->errors()['reason']);
    }
    test_result("6. Tolak pendaftaran tanpa alasan ditolak (422)", $rejectNoReasonFail);

    // ---------------------------------------------------------
    // Tes 7: Akun REJECTED menampilkan alasan saat login & bisa ajukan ulang
    // ---------------------------------------------------------
    $reqRejectOk = Request::create("/api/admin/registrations/{$createdUserId}/reject", 'POST', [
        'reason' => 'Alamat pengiriman belum lengkap RT/RW',
    ]);
    $reqRejectOk->setUserResolver(fn() => $adminUser);
    $regController->reject($createdUserId, $reqRejectOk);

    $rejectedLoginOk = false;
    $resubmitToken = null;
    try {
        $authService->login($testEmail, 'secret1234');
    } catch (HttpResponseException $e) {
        $payload = json_decode($e->getResponse()->getContent(), true);
        $rejectedLoginOk = ($payload['account_status'] ?? '') === 'REJECTED'
            && str_contains($payload['rejection_reason'] ?? '', 'Alamat pengiriman')
            && !empty($payload['resubmit_token']);
        $resubmitToken = $payload['resubmit_token'] ?? null;
    }

    // Ajukan ulang
    $resubmitOk = false;
    if ($resubmitToken) {
        $reqResubmit = Request::create('/api/auth/resubmit-registration', 'POST', [
            'email' => $testEmail,
            'resubmit_token' => $resubmitToken,
            'restaurant_name' => 'Warung Uji 7A Revisi',
            'business_type' => 'restoran',
            'address' => 'Jl. Merdeka No. 99 RT 01/02',
            'city' => 'Bandung',
            'pic_name' => 'Ani Wijaya',
            'pic_position' => 'Owner',
            'phone_number' => '081234567890',
        ]);
        $authController->resubmitRegistration($reqResubmit);
        $newUser->refresh();
        $resubmitOk = $newUser->account_status === 'PENDING' && $newUser->rejection_reason === null;
    }

    test_result("7. Akun REJECTED menampilkan alasan dan bisa ajukan ulang", $rejectedLoginOk && $resubmitOk);

    // ---------------------------------------------------------
    // Tes 8: Restoran 403 ke endpoint Admin
    // ---------------------------------------------------------
    $reqAdminCheck = Request::create("/api/admin/registrations/{$createdUserId}/approve", 'POST');
    $reqAdminCheck->setUserResolver(fn() => $restUser);
    $resForbidden = $roleMiddleware->handle($reqAdminCheck, fn() => response()->json(['ok' => true]), 'ADMIN');
    test_result("8. Restoran mendapat 403 ke endpoint Admin", $resForbidden->getStatusCode() === 403);

    // ---------------------------------------------------------
    // Tes 9: Setelah disetujui Admin bisa login
    // ---------------------------------------------------------
    $reqApprove = Request::create("/api/admin/registrations/{$createdUserId}/approve", 'POST');
    $reqApprove->setUserResolver(fn() => $adminUser);
    $regController->approve($createdUserId, $reqApprove);
    $newUser->refresh();
    $loginAfterApprove = $authService->login($testEmail, 'secret1234');

    test_result(
        "9. Setelah disetujui Admin, akun ACTIVE & bisa login",
        $newUser->account_status === 'ACTIVE' && !empty($loginAfterApprove['token']) && $newUser->approved_by_user_id === $adminUser->id
    );

    // ---------------------------------------------------------
    // Tes 10 & 11: Lupa & Reset Password sukses + kedaluwarsa + sekali pakai
    // ---------------------------------------------------------
    $rawToken = Str::random(64);
    DB::table('password_reset_tokens')->updateOrInsert(
        ['email' => $testEmail],
        ['token' => Hash::make($rawToken), 'created_at' => now()]
    );

    $reqReset = Request::create('/api/auth/reset-password', 'POST', [
        'email' => $testEmail,
        'token' => $rawToken,
        'password' => 'newpass1234',
        'password_confirmation' => 'newpass1234',
    ]);
    $resReset = $authController->resetPassword($reqReset);
    $loginNewPass = $authService->login($testEmail, 'newpass1234');

    // Cek sekali pakai: ulangi pakai token sama -> harus ditolak
    $reuseRejected = false;
    try {
        $authController->resetPassword($reqReset);
    } catch (ValidationException $e) {
        $reuseRejected = true;
    }

    // Cek kedaluwarsa (> 60 menit)
    $expiredToken = Str::random(64);
    DB::table('password_reset_tokens')->updateOrInsert(
        ['email' => $testEmail],
        ['token' => Hash::make($expiredToken), 'created_at' => now()->subMinutes(65)]
    );
    $expiredRejected = false;
    try {
        $reqExpired = Request::create('/api/auth/reset-password', 'POST', [
            'email' => $testEmail,
            'token' => $expiredToken,
            'password' => 'anotherpass12',
            'password_confirmation' => 'anotherpass12',
        ]);
        $authController->resetPassword($reqExpired);
    } catch (ValidationException $e) {
        $expiredRejected = true;
    }

    test_result("10. Reset password sukses & password baru bisa login", $resReset->getStatusCode() === 200 && !empty($loginNewPass['token']));
    test_result("11. Token reset sekali pakai & token kedaluwarsa (>60 menit) ditolak", $reuseRejected && $expiredRejected);

    // ---------------------------------------------------------
    // Tes 12: Akun SUSPENDED tidak bisa login
    // ---------------------------------------------------------
    $reqSuspend = Request::create("/api/admin/registrations/{$createdUserId}/suspend", 'POST');
    $reqSuspend->setUserResolver(fn() => $adminUser);
    $regController->suspend($createdUserId, $reqSuspend);

    $suspendedBlocked = false;
    try {
        $authService->login($testEmail, 'newpass1234');
    } catch (ValidationException $e) {
        $suspendedBlocked = true;
    }
    test_result("12. Akun SUSPENDED tidak bisa login", $suspendedBlocked);
} finally {
    // Cleanup data uji
    DB::table('password_reset_tokens')->where('email', $testEmail)->delete();
    if ($createdUserId) {
        ActivityLog::where('user_id', $createdUserId)->delete();
        Notification::where('message', 'LIKE', '%Warung Uji 7A%')->delete();
        $restId = Restaurant::where('user_id', $createdUserId)->value('id');
        if ($restId) {
            Restaurant::where('id', $restId)->delete();
        }
        User::where('id', $createdUserId)->delete();
    }
}

echo "\n========================================================\n";
echo "   REKAPITULASI HASIL VERIFIKASI TAHAP 7A               \n";
echo "========================================================\n";
echo " TOTAL TES : " . ($passed + $failed) . "\n";
echo " LULUS     : $passed\n";
echo " GAGAL     : $failed\n";
echo " STATUS    : " . ($failed === 0 ? "SEMUA TES TAHAP 7A LULUS (100% SUKSES)!" : "ADA TES GAGAL") . "\n";
echo "========================================================\n";

exit($failed === 0 ? 0 : 1);

<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\LoginRequest;
use App\Http\Resources\UserResource;
use App\Models\ActivityLog;
use App\Models\Notification;
use App\Models\Restaurant;
use App\Models\Role;
use App\Models\User;
use App\Services\AuthService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function __construct(
        protected AuthService $authService
    ) {}

    public function login(LoginRequest $request): JsonResponse
    {
        $result = $this->authService->login(
            $request->validated('email'),
            $request->validated('password'),
            $request->ip(),
            $request->userAgent()
        );

        return response()->json([
            'success' => true,
            'message' => 'Login berhasil.',
            'data' => [
                'user' => new UserResource($result['user']),
                'token' => $result['token'],
            ],
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $this->authService->logout(
            $request->user(),
            $request->ip(),
            $request->userAgent()
        );

        return response()->json([
            'success' => true,
            'message' => 'Logout berhasil.',
            'data' => null,
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        $user = $request->user()->load(['role', 'restaurant']);

        return response()->json([
            'success' => true,
            'message' => 'Data pengguna berhasil diambil.',
            'data' => new UserResource($user),
        ]);
    }

    /**
     * Public Restaurant Registration (always role RESTAURANT, status PENDING).
     */
    public function register(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'restaurant_name' => 'required|string|max:150',
            'business_type' => 'required|in:restoran,kafe,katering,hotel,lainnya',
            'address' => 'required|string|max:500',
            'city' => 'required|string|max:100',
            'pic_name' => 'required|string|max:150',
            'pic_position' => 'required|string|max:100',
            'phone_number' => ['required', 'string', 'regex:/^[0-9+\-\s()]{8,20}$/'],
            'email' => 'required|email|max:150|unique:users,email',
            'password' => 'required|string|min:8|confirmed',
            'document' => 'nullable|file|mimes:jpg,jpeg,png,pdf|max:2048',
        ], [
            'restaurant_name.required' => 'Nama restoran/usaha wajib diisi.',
            'business_type.required' => 'Jenis usaha wajib dipilih.',
            'business_type.in' => 'Jenis usaha tidak valid.',
            'address.required' => 'Alamat lengkap pengiriman wajib diisi.',
            'city.required' => 'Kota wajib diisi.',
            'pic_name.required' => 'Nama lengkap penanggung jawab wajib diisi.',
            'pic_position.required' => 'Jabatan penanggung jawab wajib diisi.',
            'phone_number.required' => 'Nomor telepon/WhatsApp wajib diisi.',
            'phone_number.regex' => 'Format nomor telepon/WhatsApp tidak valid (8-20 digit).',
            'email.required' => 'Email wajib diisi.',
            'email.email' => 'Format email tidak valid.',
            'email.unique' => 'Email ini sudah terdaftar di sistem.',
            'password.required' => 'Kata sandi wajib diisi.',
            'password.min' => 'Kata sandi minimal 8 karakter.',
            'password.confirmed' => 'Konfirmasi kata sandi tidak cocok.',
            'document.mimes' => 'Dokumen harus berformat JPG, PNG, atau PDF.',
            'document.max' => 'Ukuran dokumen maksimal 2 MB.',
        ]);

        // Role is strictly enforced as RESTAURANT on server
        $restaurantRole = Role::where('name', 'RESTAURANT')->firstOrFail();

        $documentPath = null;
        $documentName = null;
        if ($request->hasFile('document')) {
            $file = $request->file('document');
            $documentName = $file->getClientOriginalName();
            $documentPath = $file->store('registrations', 'local');
        }

        $result = DB::transaction(function () use ($validated, $restaurantRole, $documentPath, $documentName, $request) {
            $user = User::create([
                'role_id' => $restaurantRole->id,
                'name' => trim($validated['pic_name']),
                'email' => strtolower(trim($validated['email'])),
                'password' => Hash::make($validated['password']),
                'phone_number' => trim($validated['phone_number']),
                'is_active' => false,
                'account_status' => 'PENDING',
            ]);

            $code = 'RST-' . strtoupper(Str::random(6));
            $restaurant = Restaurant::create([
                'user_id' => $user->id,
                'name' => trim($validated['restaurant_name']),
                'business_type' => $validated['business_type'],
                'code' => $code,
                'address' => trim($validated['address']),
                'city' => trim($validated['city']),
                'phone_number' => trim($validated['phone_number']),
                'contact_person' => trim($validated['pic_name']),
                'pic_position' => trim($validated['pic_position']),
                'is_active' => false,
                'auto_confirm_po' => false,
                'document_path' => $documentPath,
                'document_original_name' => $documentName,
            ]);

            ActivityLog::create([
                'user_id' => $user->id,
                'action' => 'REGISTER_RESTAURANT',
                'subject_type' => Restaurant::class,
                'subject_id' => $restaurant->id,
                'old_values' => null,
                'new_values' => ['restaurant_name' => $restaurant->name, 'account_status' => 'PENDING'],
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
            ]);

            // Notify Admin
            $adminId = User::whereHas('role', fn($q) => $q->where('name', 'ADMIN'))->value('id');
            if ($adminId) {
                Notification::create([
                    'user_id' => $adminId,
                    'title' => 'Pendaftaran Restoran Baru',
                    'message' => "{$restaurant->name} ({$restaurant->city}) mendaftar sebagai mitra baru dan menunggu verifikasi.",
                    'type' => 'INFO',
                    'action_url' => '/registrations',
                    'is_read' => false,
                ]);
            }

            return ['user' => $user, 'restaurant' => $restaurant];
        });

        return response()->json([
            'success' => true,
            'message' => 'Pendaftaran terkirim, akun Anda sedang diperiksa Admin.',
            'data' => [
                'email' => $result['user']->email,
                'restaurant_name' => $result['restaurant']->name,
                'account_status' => 'PENDING',
            ],
        ], 201);
    }

    /**
     * Resubmit a REJECTED restaurant registration with updated details.
     */
    public function resubmitRegistration(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => 'required|email',
            'resubmit_token' => 'required|string',
            'restaurant_name' => 'required|string|max:150',
            'business_type' => 'required|in:restoran,kafe,katering,hotel,lainnya',
            'address' => 'required|string|max:500',
            'city' => 'required|string|max:100',
            'pic_name' => 'required|string|max:150',
            'pic_position' => 'required|string|max:100',
            'phone_number' => ['required', 'string', 'regex:/^[0-9+\-\s()]{8,20}$/'],
            'password' => 'nullable|string|min:8|confirmed',
            'document' => 'nullable|file|mimes:jpg,jpeg,png,pdf|max:2048',
        ]);

        $user = User::with('restaurant')
            ->where('email', strtolower(trim($validated['email'])))
            ->first();

        if (!$user || $user->account_status !== 'REJECTED') {
            return response()->json([
                'success' => false,
                'message' => 'Pengajuan ulang hanya berlaku untuk akun yang ditolak.',
            ], 403);
        }

        $expectedToken = hash_hmac('sha256', $user->id . '|' . $user->email, config('app.key'));
        if (!hash_equals($expectedToken, $validated['resubmit_token'])) {
            return response()->json([
                'success' => false,
                'message' => 'Token pengajuan ulang tidak valid.',
            ], 403);
        }

        $documentPath = $user->restaurant?->document_path;
        $documentName = $user->restaurant?->document_original_name;
        if ($request->hasFile('document')) {
            $file = $request->file('document');
            $documentName = $file->getClientOriginalName();
            $documentPath = $file->store('registrations', 'local');
        }

        DB::transaction(function () use ($user, $validated, $documentPath, $documentName, $request) {
            $user->name = trim($validated['pic_name']);
            $user->phone_number = trim($validated['phone_number']);
            $user->account_status = 'PENDING';
            $user->is_active = false;
            $user->rejection_reason = null;
            if (!empty($validated['password'])) {
                $user->password = Hash::make($validated['password']);
            }
            $user->save();

            if ($user->restaurant) {
                $user->restaurant->update([
                    'name' => trim($validated['restaurant_name']),
                    'business_type' => $validated['business_type'],
                    'address' => trim($validated['address']),
                    'city' => trim($validated['city']),
                    'phone_number' => trim($validated['phone_number']),
                    'contact_person' => trim($validated['pic_name']),
                    'pic_position' => trim($validated['pic_position']),
                    'is_active' => false,
                    'document_path' => $documentPath,
                    'document_original_name' => $documentName,
                ]);
            }

            ActivityLog::create([
                'user_id' => $user->id,
                'action' => 'RESUBMIT_RESTAURANT_REGISTRATION',
                'subject_type' => User::class,
                'subject_id' => $user->id,
                'old_values' => ['account_status' => 'REJECTED'],
                'new_values' => ['account_status' => 'PENDING'],
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
            ]);
        });

        return response()->json([
            'success' => true,
            'message' => 'Pendaftaran terkirim, akun Anda sedang diperiksa Admin.',
            'data' => [
                'email' => $user->email,
                'account_status' => 'PENDING',
            ],
        ]);
    }

    /**
     * Send 60-minute single-use password reset link (always returns uniform response).
     * Only ACTIVE users receive a valid reset link.
     */
    public function forgotPassword(Request $request): JsonResponse
    {
        $request->validate([
            'email' => 'required|email',
        ], [
            'email.required' => 'Email wajib diisi.',
            'email.email' => 'Format email tidak valid.',
        ]);

        $email = strtolower(trim($request->input('email')));
        $user = User::where('email', $email)->first();

        // Only ACTIVE accounts can receive reset tokens (PENDING/REJECTED/SUSPENDED excluded)
        if ($user && $user->account_status === 'ACTIVE' && $user->is_active) {
            $rawToken = Str::random(64);

            DB::table('password_reset_tokens')->updateOrInsert(
                ['email' => $email],
                [
                    'token' => Hash::make($rawToken),
                    'created_at' => now(),
                ]
            );

            $frontendUrl = rtrim(env('FRONTEND_URL', 'http://localhost:5173'), '/');
            $resetUrl = "{$frontendUrl}/reset-password?token={$rawToken}&email=" . urlencode($email);

            try {
                Mail::raw(
                    "Halo {$user->name},\n\nKami menerima permintaan reset kata sandi akun SupplyFlow Anda.\nKlik tautan berikut untuk mengatur kata sandi baru (berlaku 60 menit, sekali pakai):\n\n{$resetUrl}\n\nJika Anda tidak merasa meminta reset kata sandi, abaikan email ini.\n\nSalam,\nTim SupplyFlow",
                    function ($message) use ($email) {
                        $message->to($email)->subject('Reset Kata Sandi SupplyFlow');
                    }
                );
            } catch (\Throwable $e) {
                Log::warning("Gagal mengirim email reset password ke {$email}: " . $e->getMessage());
            }
        }

        // Uniform response regardless of whether email exists or is active
        return response()->json([
            'success' => true,
            'message' => 'Jika email terdaftar dan aktif, tautan reset kata sandi telah dikirim ke email Anda.',
        ]);
    }

    /**
     * Reset password using 60-minute single-use token.
     */
    public function resetPassword(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => 'required|email',
            'token' => 'required|string',
            'password' => 'required|string|min:8|confirmed',
        ], [
            'email.required' => 'Email wajib diisi.',
            'token.required' => 'Token reset wajib diisi.',
            'password.required' => 'Kata sandi baru wajib diisi.',
            'password.min' => 'Kata sandi baru minimal 8 karakter.',
            'password.confirmed' => 'Konfirmasi kata sandi tidak cocok.',
        ]);

        $email = strtolower(trim($validated['email']));
        $record = DB::table('password_reset_tokens')->where('email', $email)->first();

        if (
            !$record ||
            !Hash::check($validated['token'], $record->token) ||
            Carbon::parse($record->created_at)->addMinutes(60)->isPast()
        ) {
            throw ValidationException::withMessages([
                'token' => ['Tautan reset kata sandi tidak valid atau sudah kedaluwarsa.'],
            ]);
        }

        $user = User::where('email', $email)->first();
        if (!$user || $user->account_status !== 'ACTIVE' || !$user->is_active) {
            throw ValidationException::withMessages([
                'email' => ['Akun ini tidak aktif atau belum disetujui Admin.'],
            ]);
        }

        DB::transaction(function () use ($user, $validated, $email) {
            $user->password = Hash::make($validated['password']);
            $user->save();

            // Delete token so it is single-use
            DB::table('password_reset_tokens')->where('email', $email)->delete();
            $user->tokens()->delete();
        });

        return response()->json([
            'success' => true,
            'message' => 'Kata sandi berhasil diperbarui. Silakan masuk dengan kata sandi baru Anda.',
        ]);
    }
}

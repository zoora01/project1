<?php

namespace App\Services;

use App\Models\ActivityLog;
use App\Models\User;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class AuthService
{
    /**
     * Authenticate user, issue personal access token, record activity.
     */
    public function login(string $email, string $password, ?string $ipAddress = null, ?string $userAgent = null): array
    {
        $user = User::with(['role', 'restaurant'])
            ->where('email', $email)
            ->first();

        if (!$user || !Hash::check($password, $user->password)) {
            throw ValidationException::withMessages([
                'email' => ['Kombinasi email dan password tidak sesuai.'],
            ]);
        }

        if ($user->account_status === 'PENDING') {
            throw ValidationException::withMessages([
                'email' => ['Akun Anda menunggu persetujuan Admin.'],
            ]);
        }

        if ($user->account_status === 'REJECTED') {
            $resubmitToken = hash_hmac('sha256', $user->id . '|' . $user->email, config('app.key'));
            throw new HttpResponseException(response()->json([
                'success' => false,
                'message' => 'Pendaftaran akun Anda ditolak oleh Admin.',
                'account_status' => 'REJECTED',
                'rejection_reason' => $user->rejection_reason,
                'resubmit_token' => $resubmitToken,
                'registration_data' => [
                    'email' => $user->email,
                    'pic_name' => $user->name,
                    'phone_number' => $user->phone_number,
                    'restaurant_name' => $user->restaurant?->name,
                    'business_type' => $user->restaurant?->business_type ?? 'restoran',
                    'address' => $user->restaurant?->address,
                    'city' => $user->restaurant?->city,
                    'pic_position' => $user->restaurant?->pic_position,
                ],
            ], 403));
        }

        if ($user->account_status === 'SUSPENDED' || !$user->is_active) {
            throw ValidationException::withMessages([
                'email' => ['Akun Anda sedang dinonaktifkan oleh Administrator.'],
            ]);
        }

        // Update last login
        $user->update(['last_login_at' => now()]);

        // Revoke previous tokens if needed or issue new token
        $token = $user->createToken('supplyflow_token', [$user->role?->name ?? 'GUEST'])->plainTextToken;

        // Record activity log
        ActivityLog::create([
            'user_id' => $user->id,
            'action' => 'LOGIN',
            'subject_type' => User::class,
            'subject_id' => $user->id,
            'old_values' => null,
            'new_values' => ['email' => $user->email, 'role' => $user->role?->name],
            'ip_address' => $ipAddress,
            'user_agent' => $userAgent,
        ]);

        return [
            'user' => $user,
            'token' => $token,
        ];
    }

    /**
     * Logout and revoke tokens.
     */
    public function logout(User $user, ?string $ipAddress = null, ?string $userAgent = null): void
    {
        $user->currentAccessToken()?->delete();

        ActivityLog::create([
            'user_id' => $user->id,
            'action' => 'LOGOUT',
            'subject_type' => User::class,
            'subject_id' => $user->id,
            'old_values' => null,
            'new_values' => null,
            'ip_address' => $ipAddress,
            'user_agent' => $userAgent,
        ]);
    }
}

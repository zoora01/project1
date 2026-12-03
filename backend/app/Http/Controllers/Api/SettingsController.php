<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\ActivityLog;
use App\Models\Supplier;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class SettingsController extends Controller
{
    /**
     * Public company identity for Login, Sidebar, and Header.
     */
    public function publicCompanyInfo(): JsonResponse
    {
        $company = Supplier::orderBy('id')->first();

        return response()->json([
            'success' => true,
            'data' => [
                'name' => $company?->name ?: 'PT Wiragati Utama',
                'address' => $company?->address ?: '',
                'city' => $company?->city ?: '',
                'phone_number' => $company?->phone_number ?: '',
                'email' => $company?->email ?: '',
                'bank_name' => $company?->bank_name ?: '',
                'bank_account_number' => $company?->bank_account_number ?: '',
                'bank_account_holder' => $company?->bank_account_holder ?: '',
            ],
        ]);
    }

    /**
     * Get all settings data for the authenticated user.
     */
    public function show(Request $request): JsonResponse
    {
        $user = $request->user()->load(['role', 'restaurant']);
        $company = Supplier::orderBy('id')->first();

        return response()->json([
            'success' => true,
            'data' => [
                'user' => new UserResource($user),
                'restaurant' => $user->isRestaurant() && $user->restaurant ? [
                    'id' => $user->restaurant->id,
                    'name' => $user->restaurant->name,
                    'business_type' => $user->restaurant->business_type,
                    'code' => $user->restaurant->code,
                    'address' => $user->restaurant->address,
                    'city' => $user->restaurant->city,
                    'phone_number' => $user->restaurant->phone_number,
                    'contact_person' => $user->restaurant->contact_person,
                    'pic_position' => $user->restaurant->pic_position,
                ] : null,
                'company' => $company ? [
                    'id' => $company->id,
                    'name' => $company->name,
                    'code' => $company->code,
                    'address' => $company->address,
                    'city' => $company->city,
                    'phone_number' => $company->phone_number,
                    'email' => $company->email,
                    'contact_person' => $company->contact_person,
                    'bank_name' => $company->bank_name,
                    'bank_account_number' => $company->bank_account_number,
                    'bank_account_holder' => $company->bank_account_holder,
                ] : null,
            ],
        ]);
    }

    /**
     * Update current user's profile (name & phone_number only; email is read-only).
     */
    public function updateProfile(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'phone_number' => ['required', 'string', 'max:30'],
        ], [
            'name.required' => 'Nama lengkap wajib diisi.',
            'phone_number.required' => 'Nomor telepon wajib diisi.',
        ]);

        $oldValues = [
            'name' => $user->name,
            'phone_number' => $user->phone_number,
        ];

        $user->update([
            'name' => trim($validated['name']),
            'phone_number' => trim($validated['phone_number']),
        ]);

        ActivityLog::create([
            'user_id' => $user->id,
            'action' => 'UPDATE_PROFILE',
            'subject_type' => get_class($user),
            'subject_id' => $user->id,
            'old_values' => $oldValues,
            'new_values' => [
                'name' => $user->name,
                'phone_number' => $user->phone_number,
            ],
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Profil akun berhasil diperbarui.',
            'data' => new UserResource($user->fresh(['role', 'restaurant'])),
        ]);
    }

    /**
     * Update current user's password after verifying current_password.
     */
    public function updatePassword(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'current_password' => ['required', 'string'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ], [
            'current_password.required' => 'Kata sandi lama wajib diisi.',
            'password.required' => 'Kata sandi baru wajib diisi.',
            'password.min' => 'Kata sandi baru minimal 8 karakter.',
            'password.confirmed' => 'Konfirmasi kata sandi baru tidak cocok.',
        ]);

        if (!Hash::check($validated['current_password'], $user->password)) {
            throw ValidationException::withMessages([
                'current_password' => ['Kata sandi lama yang Anda masukkan salah.'],
            ]);
        }

        $user->update([
            'password' => Hash::make($validated['password']),
        ]);

        ActivityLog::create([
            'user_id' => $user->id,
            'action' => 'UPDATE_PASSWORD',
            'subject_type' => get_class($user),
            'subject_id' => $user->id,
            'old_values' => null,
            'new_values' => ['password_updated' => true],
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Kata sandi berhasil diperbarui.',
        ]);
    }

    /**
     * Update own restaurant data (RESTAURANT role only, scoped strictly to $user->restaurant).
     */
    public function updateRestaurant(Request $request): JsonResponse
    {
        $user = $request->user();
        if (!$user->isRestaurant() || !$user->restaurant) {
            return response()->json([
                'success' => false,
                'message' => 'Hanya akun restoran yang dapat mengubah data restoran.',
            ], 403);
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'contact_person' => ['required', 'string', 'max:255'],
            'pic_position' => ['required', 'string', 'max:100'],
            'address' => ['required', 'string', 'max:1000'],
            'city' => ['required', 'string', 'max:100'],
            'phone_number' => ['required', 'string', 'max:30'],
        ], [
            'name.required' => 'Nama restoran wajib diisi.',
            'contact_person.required' => 'Nama penanggung jawab wajib diisi.',
            'pic_position.required' => 'Jabatan penanggung jawab wajib diisi.',
            'address.required' => 'Alamat pengiriman utama wajib diisi.',
            'city.required' => 'Kota wajib diisi.',
            'phone_number.required' => 'Nomor telepon restoran wajib diisi.',
        ]);

        $restaurant = $user->restaurant;
        $oldValues = [
            'name' => $restaurant->name,
            'contact_person' => $restaurant->contact_person,
            'pic_position' => $restaurant->pic_position,
            'address' => $restaurant->address,
            'city' => $restaurant->city,
            'phone_number' => $restaurant->phone_number,
        ];

        $restaurant->update([
            'name' => trim($validated['name']),
            'contact_person' => trim($validated['contact_person']),
            'pic_position' => trim($validated['pic_position']),
            'address' => trim($validated['address']),
            'city' => trim($validated['city']),
            'phone_number' => trim($validated['phone_number']),
        ]);

        ActivityLog::create([
            'user_id' => $user->id,
            'action' => 'UPDATE_RESTAURANT_PROFILE',
            'subject_type' => get_class($restaurant),
            'subject_id' => $restaurant->id,
            'old_values' => $oldValues,
            'new_values' => $restaurant->only(['name', 'contact_person', 'pic_position', 'address', 'city', 'phone_number']),
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Data restoran berhasil diperbarui.',
            'data' => [
                'user' => new UserResource($user->fresh(['role', 'restaurant'])),
                'restaurant' => $restaurant->fresh(),
            ],
        ]);
    }

    /**
     * Update Company Data (ADMIN role only).
     */
    public function updateCompany(Request $request): JsonResponse
    {
        $user = $request->user();
        if (!$user->isAdmin()) {
            return response()->json([
                'success' => false,
                'message' => 'Hanya Admin yang dapat mengubah data perusahaan.',
            ], 403);
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'address' => ['required', 'string', 'max:1000'],
            'city' => ['nullable', 'string', 'max:100'],
            'phone_number' => ['required', 'string', 'max:30'],
            'email' => ['nullable', 'email', 'max:255'],
            'contact_person' => ['nullable', 'string', 'max:255'],
            'bank_name' => ['nullable', 'string', 'max:100'],
            'bank_account_number' => ['nullable', 'string', 'max:100'],
            'bank_account_holder' => ['nullable', 'string', 'max:255'],
        ], [
            'name.required' => 'Nama perusahaan wajib diisi.',
            'address.required' => 'Alamat perusahaan wajib diisi.',
            'phone_number.required' => 'Nomor telepon perusahaan wajib diisi.',
            'email.email' => 'Format email perusahaan tidak valid.',
        ]);

        $company = Supplier::orderBy('id')->first();
        if (!$company) {
            $company = Supplier::create([
                'name' => trim($validated['name']),
                'code' => 'SUP-WGU',
                'address' => trim($validated['address']),
                'city' => $validated['city'] ?? null,
                'phone_number' => trim($validated['phone_number']),
                'email' => $validated['email'] ?? null,
                'contact_person' => $validated['contact_person'] ?? null,
                'bank_name' => $validated['bank_name'] ?? null,
                'bank_account_number' => $validated['bank_account_number'] ?? null,
                'bank_account_holder' => $validated['bank_account_holder'] ?? null,
                'is_active' => true,
            ]);
        } else {
            $oldValues = $company->only([
                'name', 'address', 'city', 'phone_number', 'email',
                'contact_person', 'bank_name', 'bank_account_number', 'bank_account_holder',
            ]);

            $company->update([
                'name' => trim($validated['name']),
                'address' => trim($validated['address']),
                'city' => isset($validated['city']) ? trim($validated['city']) : null,
                'phone_number' => trim($validated['phone_number']),
                'email' => isset($validated['email']) ? trim($validated['email']) : null,
                'contact_person' => isset($validated['contact_person']) ? trim($validated['contact_person']) : null,
                'bank_name' => isset($validated['bank_name']) ? trim($validated['bank_name']) : null,
                'bank_account_number' => isset($validated['bank_account_number']) ? trim($validated['bank_account_number']) : null,
                'bank_account_holder' => isset($validated['bank_account_holder']) ? trim($validated['bank_account_holder']) : null,
            ]);

            ActivityLog::create([
                'user_id' => $user->id,
                'action' => 'UPDATE_COMPANY_SETTINGS',
                'subject_type' => get_class($company),
                'subject_id' => $company->id,
                'old_values' => $oldValues,
                'new_values' => $company->only([
                    'name', 'address', 'city', 'phone_number', 'email',
                    'contact_person', 'bank_name', 'bank_account_number', 'bank_account_holder',
                ]),
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
            ]);
        }

        return response()->json([
            'success' => true,
            'message' => 'Data perusahaan berhasil diperbarui.',
            'data' => $company->fresh(),
        ]);
    }
}


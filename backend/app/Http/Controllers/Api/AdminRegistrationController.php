<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Restaurant;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class AdminRegistrationController extends Controller
{
    /**
     * List restaurant accounts / registrations with PENDING first.
     */
    public function index(Request $request): JsonResponse
    {
        $query = User::with(['role', 'restaurant', 'approvedBy'])
            ->whereHas('role', fn($q) => $q->where('name', 'RESTAURANT'));

        if ($request->filled('status')) {
            $query->where('account_status', strtoupper($request->input('status')));
        }

        if ($request->filled('q')) {
            $q = $request->input('q');
            $query->where(function ($sub) use ($q) {
                $sub->where('name', 'LIKE', "%{$q}%")
                    ->orWhere('email', 'LIKE', "%{$q}%")
                    ->orWhereHas('restaurant', function ($r) use ($q) {
                        $r->where('name', 'LIKE', "%{$q}%")
                            ->orWhere('city', 'LIKE', "%{$q}%")
                            ->orWhere('contact_person', 'LIKE', "%{$q}%");
                    });
            });
        }

        $perPage = (int)$request->input('per_page', 15);
        $users = $query
            ->orderByRaw("CASE WHEN account_status = 'PENDING' THEN 0 ELSE 1 END, id DESC")
            ->paginate($perPage);

        $pendingCount = User::whereHas('role', fn($q) => $q->where('name', 'RESTAURANT'))
            ->where('account_status', 'PENDING')
            ->count();

        $data = $users->getCollection()->map(fn(User $u) => $this->formatRegistration($u));

        return response()->json([
            'success' => true,
            'message' => 'Daftar pendaftaran & akun restoran berhasil diambil.',
            'data' => $data,
            'meta' => [
                'current_page' => $users->currentPage(),
                'last_page' => $users->lastPage(),
                'per_page' => $users->perPage(),
                'total' => $users->total(),
                'pending_count' => $pendingCount,
            ],
        ]);
    }

    /**
     * Show detailed registration / restaurant account info.
     */
    public function show(int $id): JsonResponse
    {
        $user = User::with(['role', 'restaurant', 'approvedBy'])
            ->whereHas('role', fn($q) => $q->where('name', 'RESTAURANT'))
            ->findOrFail($id);

        return response()->json([
            'success' => true,
            'data' => $this->formatRegistration($user),
        ]);
    }

    /**
     * Approve a PENDING / REJECTED / SUSPENDED restaurant account.
     */
    public function approve(int $id, Request $request): JsonResponse
    {
        $admin = $request->user();

        $user = DB::transaction(function () use ($id, $admin) {
            /** @var User $user */
            $user = User::with('restaurant')
                ->whereHas('role', fn($q) => $q->where('name', 'RESTAURANT'))
                ->lockForUpdate()
                ->findOrFail($id);

            $oldStatus = $user->account_status;
            $user->account_status = 'ACTIVE';
            $user->is_active = true;
            $user->rejection_reason = null;
            $user->approved_by_user_id = $admin->id;
            $user->approved_at = now();
            $user->save();

            if ($user->restaurant) {
                $user->restaurant->is_active = true;
                $user->restaurant->save();
            }

            ActivityLog::create([
                'user_id' => $admin->id,
                'action' => 'APPROVE_RESTAURANT_REGISTRATION',
                'subject_type' => User::class,
                'subject_id' => $user->id,
                'old_values' => ['account_status' => $oldStatus],
                'new_values' => ['account_status' => 'ACTIVE'],
                'ip_address' => request()->ip(),
                'user_agent' => request()->userAgent(),
            ]);

            return $user;
        });

        // Send notification email (logged if MAIL_MAILER=log)
        $this->sendDecisionEmail(
            $user->email,
            'Pendaftaran Mitra SupplyFlow Disetujui',
            "Halo {$user->name},\n\nSelamat! Pendaftaran restoran \"{$user->restaurant?->name}\" di SupplyFlow telah disetujui oleh Admin.\nAnda sekarang dapat masuk ke sistem menggunakan email dan kata sandi yang telah didaftarkan.\n\nSalam,\nTim SupplyFlow"
        );

        return response()->json([
            'success' => true,
            'message' => "Akun restoran {$user->restaurant?->name} berhasil disetujui dan diaktifkan.",
            'data' => $this->formatRegistration($user->fresh(['role', 'restaurant', 'approvedBy'])),
        ]);
    }

    /**
     * Reject a restaurant registration with mandatory reason.
     */
    public function reject(int $id, Request $request): JsonResponse
    {
        $validated = $request->validate([
            'reason' => 'required|string|min:3|max:1000',
        ], [
            'reason.required' => 'Alasan penolakan wajib diisi.',
            'reason.min' => 'Alasan penolakan minimal 3 karakter.',
        ]);

        $admin = $request->user();
        $reason = trim($validated['reason']);

        $user = DB::transaction(function () use ($id, $admin, $reason) {
            /** @var User $user */
            $user = User::with('restaurant')
                ->whereHas('role', fn($q) => $q->where('name', 'RESTAURANT'))
                ->lockForUpdate()
                ->findOrFail($id);

            $oldStatus = $user->account_status;
            $user->account_status = 'REJECTED';
            $user->is_active = false;
            $user->rejection_reason = $reason;
            $user->save();

            if ($user->restaurant) {
                $user->restaurant->is_active = false;
                $user->restaurant->save();
            }

            $user->tokens()->delete();

            ActivityLog::create([
                'user_id' => $admin->id,
                'action' => 'REJECT_RESTAURANT_REGISTRATION',
                'subject_type' => User::class,
                'subject_id' => $user->id,
                'old_values' => ['account_status' => $oldStatus],
                'new_values' => ['account_status' => 'REJECTED', 'reason' => $reason],
                'ip_address' => request()->ip(),
                'user_agent' => request()->userAgent(),
            ]);

            return $user;
        });

        $this->sendDecisionEmail(
            $user->email,
            'Pendaftaran Mitra SupplyFlow Ditolak',
            "Halo {$user->name},\n\nMohon maaf, pendaftaran restoran \"{$user->restaurant?->name}\" belum dapat disetujui.\nAlasan: {$reason}\n\nAnda dapat login kembali untuk melihat alasan ini serta memperbaiki dan mengajukan ulang pendaftaran Anda.\n\nSalam,\nTim SupplyFlow"
        );

        return response()->json([
            'success' => true,
            'message' => "Pendaftaran restoran {$user->restaurant?->name} telah ditolak.",
            'data' => $this->formatRegistration($user->fresh(['role', 'restaurant', 'approvedBy'])),
        ]);
    }

    /**
     * Suspend an active restaurant account (order history preserved).
     */
    public function suspend(int $id, Request $request): JsonResponse
    {
        $admin = $request->user();

        $user = DB::transaction(function () use ($id, $admin) {
            /** @var User $user */
            $user = User::with('restaurant')
                ->whereHas('role', fn($q) => $q->where('name', 'RESTAURANT'))
                ->lockForUpdate()
                ->findOrFail($id);

            $oldStatus = $user->account_status;
            $user->account_status = 'SUSPENDED';
            $user->is_active = false;
            $user->save();

            if ($user->restaurant) {
                $user->restaurant->is_active = false;
                $user->restaurant->save();
            }

            $user->tokens()->delete();

            ActivityLog::create([
                'user_id' => $admin->id,
                'action' => 'SUSPEND_RESTAURANT_ACCOUNT',
                'subject_type' => User::class,
                'subject_id' => $user->id,
                'old_values' => ['account_status' => $oldStatus],
                'new_values' => ['account_status' => 'SUSPENDED'],
                'ip_address' => request()->ip(),
                'user_agent' => request()->userAgent(),
            ]);

            return $user;
        });

        return response()->json([
            'success' => true,
            'message' => "Akun restoran {$user->restaurant?->name} berhasil dinonaktifkan.",
            'data' => $this->formatRegistration($user->fresh(['role', 'restaurant', 'approvedBy'])),
        ]);
    }

    /**
     * Generate a one-time temporary password for a restaurant user (Admin only).
     */
    public function resetPassword(int $id, Request $request): JsonResponse
    {
        $admin = $request->user();
        $user = User::with('restaurant')
            ->whereHas('role', fn($q) => $q->where('name', 'RESTAURANT'))
            ->findOrFail($id);

        $tempPassword = Str::random(10);
        $user->password = Hash::make($tempPassword);
        $user->save();
        $user->tokens()->delete();

        ActivityLog::create([
            'user_id' => $admin->id,
            'action' => 'ADMIN_RESET_RESTAURANT_PASSWORD',
            'subject_type' => User::class,
            'subject_id' => $user->id,
            'old_values' => null,
            'new_values' => ['reset_by_admin' => $admin->id],
            'ip_address' => request()->ip(),
            'user_agent' => request()->userAgent(),
        ]);

        return response()->json([
            'success' => true,
            'message' => "Password sementara untuk {$user->email} berhasil dibuat.",
            'data' => [
                'user_id' => $user->id,
                'email' => $user->email,
                'temporary_password' => $tempPassword,
            ],
        ]);
    }

    /**
     * Serve uploaded registration document privately to authenticated Admin only.
     */
    public function downloadDocument(int $id)
    {
        $user = User::with('restaurant')
            ->whereHas('role', fn($q) => $q->where('name', 'RESTAURANT'))
            ->findOrFail($id);

        $path = $user->restaurant?->document_path;
        if (!$path || !Storage::disk('local')->exists($path)) {
            return response()->json([
                'success' => false,
                'message' => 'Dokumen pendaftaran tidak ditemukan.',
            ], 404);
        }

        $filename = $user->restaurant->document_original_name ?: basename($path);
        return Storage::disk('local')->response($path, $filename);
    }

    protected function formatRegistration(User $user): array
    {
        $r = $user->restaurant;
        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'phone_number' => $user->phone_number,
            'account_status' => $user->account_status,
            'is_active' => (bool)$user->is_active,
            'rejection_reason' => $user->rejection_reason,
            'approved_by_name' => $user->approvedBy?->name,
            'approved_at' => $user->approved_at?->toIso8601String(),
            'created_at' => $user->created_at?->toIso8601String(),
            'restaurant' => $r ? [
                'id' => $r->id,
                'name' => $r->name,
                'business_type' => $r->business_type,
                'code' => $r->code,
                'address' => $r->address,
                'city' => $r->city,
                'phone_number' => $r->phone_number,
                'contact_person' => $r->contact_person,
                'pic_position' => $r->pic_position,
                'has_document' => !empty($r->document_path),
                'document_original_name' => $r->document_original_name,
            ] : null,
        ];
    }

    protected function sendDecisionEmail(string $to, string $subject, string $body): void
    {
        try {
            Mail::raw($body, function ($message) use ($to, $subject) {
                $message->to($to)->subject($subject);
            });
        } catch (\Throwable $e) {
            Log::warning("Gagal mengirim email keputusan pendaftaran ke {$to}: " . $e->getMessage());
        }
    }
}


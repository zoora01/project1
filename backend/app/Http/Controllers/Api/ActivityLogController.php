<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\ActivityLogResource;
use App\Models\ActivityLog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ActivityLogController extends Controller
{
    /**
     * Get paginated activity logs.
     * Enforces tenant isolation for Restaurant and Supplier; Admin can view all.
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = ActivityLog::with('user.role');

        if ($user->isAdmin()) {
            if ($request->filled('user_id')) {
                $query->where('user_id', $request->input('user_id'));
            }
            if ($request->filled('role')) {
                $query->whereHas('user.role', fn($rq) => $rq->where('name', $request->input('role')));
            }
        } else {
            // Strictly isolated to current user for non-admin roles
            $query->where('user_id', $user->id);
        }

        if ($request->filled('action')) {
            $query->where('action', $request->input('action'));
        }

        if ($request->filled('subject_type')) {
            $query->where('subject_type', 'LIKE', '%' . $request->input('subject_type') . '%');
        }

        if ($request->filled('date_from')) {
            $query->whereDate('created_at', '>=', $request->input('date_from'));
        }

        if ($request->filled('date_to')) {
            $query->whereDate('created_at', '<=', $request->input('date_to'));
        }

        if ($request->filled('q')) {
            $q = $request->input('q');
            $query->where(function ($sub) use ($q) {
                $sub->where('action', 'LIKE', "%{$q}%")
                    ->orWhere('ip_address', 'LIKE', "%{$q}%")
                    ->orWhereHas('user', fn($uq) => $uq->where('name', 'LIKE', "%{$q}%"));
            });
        }

        $perPage = (int)$request->input('per_page', 15);
        $logs = $query->orderBy('id', 'desc')->paginate($perPage);

        return response()->json([
            'success' => true,
            'message' => 'Daftar log aktivitas berhasil diambil.',
            'data' => ActivityLogResource::collection($logs),
            'meta' => [
                'current_page' => $logs->currentPage(),
                'last_page' => $logs->lastPage(),
                'per_page' => $logs->perPage(),
                'total' => $logs->total(),
            ],
        ]);
    }

    /**
     * Get a single activity log detail.
     */
    public function show(int $id, Request $request): JsonResponse
    {
        $user = $request->user();
        $log = ActivityLog::with('user.role')->findOrFail($id);

        if (!$user->isAdmin() && $log->user_id !== $user->id) {
            return response()->json([
                'success' => false,
                'message' => 'Akses ditolak. Anda tidak berhak melihat log aktivitas pengguna lain.',
            ], 403);
        }

        return response()->json([
            'success' => true,
            'message' => 'Detail log aktivitas berhasil diambil.',
            'data' => new ActivityLogResource($log),
        ]);
    }
}

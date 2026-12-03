<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class CheckRole
{
    /**
     * Handle an incoming request.
     *
     * @param  \Closure(\Illuminate\Http\Request): (\Symfony\Component\HttpFoundation\Response)  $next
     * @param  string  ...$roles
     */
    public function handle(Request $request, Closure $next, ...$roles): Response
    {
        $user = $request->user();

        if (!$user) {
            return response()->json([
                'success' => false,
                'message' => 'Tidak terautentikasi. Silakan login terlebih dahulu.',
            ], 401);
        }

        if (!$user->is_active) {
            return response()->json([
                'success' => false,
                'message' => 'Akun Anda dinonaktifkan oleh Administrator.',
            ], 403);
        }

        $userRole = $user->role?->name;

        if (!in_array($userRole, $roles, true)) {
            return response()->json([
                'success' => false,
                'message' => "Akses ditolak. Endpoint ini membutuhkan peran: " . implode(' atau ', $roles) . ".",
            ], 403);
        }

        return $next($request);
    }
}

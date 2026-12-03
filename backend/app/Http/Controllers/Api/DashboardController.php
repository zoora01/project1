<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\PurchaseOrderResource;
use App\Models\ActivityLog;
use App\Models\Product;
use App\Models\PurchaseOrder;
use App\Models\Restaurant;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DashboardController extends Controller
{
    public function stats(Request $request): JsonResponse
    {
        $user = $request->user();
        $role = $user->role?->name;

        if ($role === 'RESTAURANT') {
            return $this->getRestaurantStats($user);
        } else {
            return $this->getAdminStats($user);
        }
    }

    protected function getRestaurantStats(User $user): JsonResponse
    {
        $restoId = $user->restaurant?->id ?? 1;

        $activeOrders = PurchaseOrder::where('restaurant_id', $restoId)
            ->whereIn('status', ['SUBMITTED', 'CONFIRMED', 'PROCESSING'])
            ->count();

        $inTransitOrders = PurchaseOrder::where('restaurant_id', $restoId)
            ->where('status', 'SHIPPED')
            ->count();

        $needPaymentOrders = PurchaseOrder::where('restaurant_id', $restoId)
            ->where('status', 'RECEIVED')
            ->count();

        $monthlySpend = PurchaseOrder::where('restaurant_id', $restoId)
            ->whereIn('status', ['RECEIVED', 'COMPLETED'])
            ->sum('total_amount');

        $recentOrders = PurchaseOrder::with(['supplier', 'items'])
            ->where('restaurant_id', $restoId)
            ->orderBy('id', 'desc')
            ->limit(6)
            ->get();

        return response()->json([
            'success' => true,
            'role' => 'RESTAURANT',
            'data' => [
                'metrics' => [
                    'active_orders' => $activeOrders,
                    'in_transit_orders' => $inTransitOrders,
                    'need_payment_orders' => $needPaymentOrders,
                    'monthly_spend' => (float)$monthlySpend,
                ],
                'recent_orders' => PurchaseOrderResource::collection($recentOrders),
            ],
        ]);
    }

    protected function getAdminStats(User $user): JsonResponse
    {
        $totalUsers = User::count();
        $totalRestaurants = Restaurant::count();
        $totalSuppliers = Supplier::count();
        $totalProducts = Product::count();
        $totalOrders = PurchaseOrder::count();
        $totalTransactionVolume = PurchaseOrder::sum('total_amount');

        $recentLogs = ActivityLog::with('user')
            ->orderBy('id', 'desc')
            ->limit(8)
            ->get();

        $recentOrders = PurchaseOrder::with(['restaurant', 'supplier'])
            ->orderBy('id', 'desc')
            ->limit(6)
            ->get();

        return response()->json([
            'success' => true,
            'role' => 'ADMIN',
            'data' => [
                'metrics' => [
                    'total_users' => $totalUsers,
                    'total_restaurants' => $totalRestaurants,
                    'total_suppliers' => $totalSuppliers,
                    'total_products' => $totalProducts,
                    'total_orders' => $totalOrders,
                    'total_volume' => (float)$totalTransactionVolume,
                ],
                'recent_logs' => $recentLogs,
                'recent_orders' => PurchaseOrderResource::collection($recentOrders),
            ],
        ]);
    }
}

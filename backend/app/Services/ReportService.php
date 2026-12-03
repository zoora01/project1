<?php

namespace App\Services;

use App\Models\Category;
use App\Models\GoodsReceipt;
use App\Models\GoodsReceiptItem;
use App\Models\Payment;
use App\Models\Product;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use App\Models\Shipment;
use App\Models\Supplier;
use App\Models\SupplierProduct;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

class ReportService
{
    /**
     * Build base PO query with role-based tenant isolation.
     */
    public function getBasePOQuery(User $user, ?string $startDate = null, ?string $endDate = null, ?int $restaurantId = null, ?int $supplierId = null): Builder
    {
        $query = PurchaseOrder::query();

        if ($user->isRestaurant()) {
            $query->where('restaurant_id', $user->restaurant?->id);
        } elseif ($user->isAdmin()) {
            if ($restaurantId) {
                $query->where('restaurant_id', $restaurantId);
            }
            if ($supplierId) {
                $query->where('supplier_id', $supplierId);
            }
        }

        if ($startDate) {
            $query->whereDate('order_date', '>=', $startDate);
        }

        if ($endDate) {
            $query->whereDate('order_date', '<=', $endDate);
        }

        return $query;
    }

    /**
     * Generate complete summary report metrics.
     */
    public function getSummaryReport(User $user, ?string $startDate = null, ?string $endDate = null, ?int $restaurantId = null, ?int $supplierId = null): array
    {
        // 1. Orders metrics
        $poQuery = $this->getBasePOQuery($user, $startDate, $endDate, $restaurantId, $supplierId);
        $poList = (clone $poQuery)->with(['restaurant', 'supplier'])->get();

        $poIds = $poList->pluck('id')->toArray();
        $totalOrdersCount = $poList->count();
        $totalOrdersAmount = round((float)$poList->sum('total_amount'), 2);
        $averageOrderAmount = $totalOrdersCount > 0 ? round($totalOrdersAmount / $totalOrdersCount, 2) : 0;

        $ordersByStatus = [
            'DRAFT' => 0,
            'SUBMITTED' => 0,
            'CONFIRMED' => 0,
            'PROCESSING' => 0,
            'SHIPPED' => 0,
            'RECEIVED' => 0,
            'COMPLETED' => 0,
            'CANCELLED' => 0,
            'REJECTED' => 0,
        ];

        foreach ($poList as $po) {
            $st = strtoupper($po->status);
            if (isset($ordersByStatus[$st])) {
                $ordersByStatus[$st]++;
            }
        }

        // 2. Fulfillment / Shipment metrics
        $shipmentsQuery = Shipment::query();
        if ($user->isRestaurant()) {
            $shipmentsQuery->whereHas('purchaseOrder', fn($q) => $q->where('restaurant_id', $user->restaurant?->id));
        } elseif ($user->isAdmin()) {
            if ($restaurantId) {
                $shipmentsQuery->whereHas('purchaseOrder', fn($q) => $q->where('restaurant_id', $restaurantId));
            }
            if ($supplierId) {
                $shipmentsQuery->whereHas('purchaseOrder', fn($q) => $q->where('supplier_id', $supplierId));
            }
        }

        if ($startDate) {
            $shipmentsQuery->whereDate('created_at', '>=', $startDate);
        }
        if ($endDate) {
            $shipmentsQuery->whereDate('created_at', '<=', $endDate);
        }

        $shipments = $shipmentsQuery->get();
        $totalShipmentsCount = $shipments->count();
        $shipmentsByStatus = [
            'PREPARING' => $shipments->where('status', 'PREPARING')->count(),
            'IN_TRANSIT' => $shipments->where('status', 'IN_TRANSIT')->count(),
            'ARRIVED' => $shipments->where('status', 'ARRIVED')->count(),
        ];

        // 3. Goods Receipt & Quality metrics
        $grQuery = GoodsReceipt::query();
        if ($user->isRestaurant()) {
            $grQuery->whereHas('purchaseOrder', fn($q) => $q->where('restaurant_id', $user->restaurant?->id));
        } elseif ($user->isAdmin()) {
            if ($restaurantId) {
                $grQuery->whereHas('purchaseOrder', fn($q) => $q->where('restaurant_id', $restaurantId));
            }
            if ($supplierId) {
                $grQuery->whereHas('purchaseOrder', fn($q) => $q->where('supplier_id', $supplierId));
            }
        }

        if ($startDate) {
            $grQuery->whereDate('received_date', '>=', $startDate);
        }
        if ($endDate) {
            $grQuery->whereDate('received_date', '<=', $endDate);
        }

        $goodsReceipts = (clone $grQuery)->with('items')->get();
        $totalReceiptsCount = $goodsReceipts->count();
        $goodConditionCount = $goodsReceipts->where('overall_condition', 'GOOD')->count();
        $issuesConditionCount = $goodsReceipts->where('overall_condition', 'ISSUES_FOUND')->count();

        $totalGoodQty = 0;
        $totalDamagedQty = 0;
        $totalMissingQty = 0;

        foreach ($goodsReceipts as $gr) {
            foreach ($gr->items as $item) {
                $totalGoodQty += (float)$item->received_good_qty;
                $totalDamagedQty += (float)($item->received_damaged_qty ?? 0);
                $totalMissingQty += (float)($item->received_missing_qty ?? 0);
            }
        }

        $totalReceivedItems = $totalGoodQty + $totalDamagedQty + $totalMissingQty;
        $goodQualityRate = $totalReceivedItems > 0
            ? round(($totalGoodQty / $totalReceivedItems) * 100, 1)
            : 100.0;

        // 4. Financial & Payment metrics
        // Tagihan bersih dihitung dari Goods Receipts (hanya barang kondisi baik)
        $totalBilledAmount = round((float)$goodsReceipts->sum('final_payable_amount'), 2);

        $paymentsQuery = Payment::query();
        if ($user->isRestaurant()) {
            $paymentsQuery->whereHas('purchaseOrder', fn($q) => $q->where('restaurant_id', $user->restaurant?->id));
        } elseif ($user->isAdmin()) {
            if ($restaurantId) {
                $paymentsQuery->whereHas('purchaseOrder', fn($q) => $q->where('restaurant_id', $restaurantId));
            }
            if ($supplierId) {
                $paymentsQuery->whereHas('purchaseOrder', fn($q) => $q->where('supplier_id', $supplierId));
            }
        }

        if ($startDate) {
            $paymentsQuery->whereDate('payment_date', '>=', $startDate);
        }
        if ($endDate) {
            $paymentsQuery->whereDate('payment_date', '<=', $endDate);
        }

        $payments = $paymentsQuery->get();
        $totalPaidAmount = round((float)$payments->where('status', 'PAID')->sum('amount_paid'), 2);
        $totalPendingAmount = round((float)$payments->where('status', 'PENDING_VERIFICATION')->sum('amount_paid'), 2);
        $totalRejectedAmount = round((float)$payments->where('status', 'REJECTED')->sum('amount_paid'), 2);
        $outstandingBalance = max(0, round($totalBilledAmount - $totalPaidAmount, 2));

        $paymentSettlementRate = $totalBilledAmount > 0
            ? round(($totalPaidAmount / $totalBilledAmount) * 100, 1)
            : 100.0;

        return [
            'period' => [
                'start_date' => $startDate,
                'end_date' => $endDate,
            ],
            'orders' => [
                'total_count' => $totalOrdersCount,
                'total_amount' => $totalOrdersAmount,
                'average_amount' => $averageOrderAmount,
                'by_status' => $ordersByStatus,
            ],
            'fulfillment' => [
                'total_shipments' => $totalShipmentsCount,
                'by_status' => $shipmentsByStatus,
                'completed_rate' => $totalShipmentsCount > 0
                    ? round(($shipmentsByStatus['ARRIVED'] / $totalShipmentsCount) * 100, 1)
                    : 100.0,
            ],
            'goods_receipts' => [
                'total_receipts' => $totalReceiptsCount,
                'good_condition_count' => $goodConditionCount,
                'issues_condition_count' => $issuesConditionCount,
                'total_good_qty' => $totalGoodQty,
                'total_damaged_qty' => $totalDamagedQty,
                'total_missing_qty' => $totalMissingQty,
                'good_quality_rate' => $goodQualityRate,
            ],
            'financial' => [
                'total_billed_amount' => $totalBilledAmount,
                'total_paid_amount' => $totalPaidAmount,
                'total_pending_amount' => $totalPendingAmount,
                'total_rejected_amount' => $totalRejectedAmount,
                'outstanding_balance' => $outstandingBalance,
                'settlement_rate' => $paymentSettlementRate,
            ],
        ];
    }

    /**
     * Get detailed orders report list.
     */
    public function getOrdersReport(User $user, ?string $startDate = null, ?string $endDate = null, ?string $status = null, ?int $restaurantId = null, ?int $supplierId = null, int $perPage = 15)
    {
        $query = $this->getBasePOQuery($user, $startDate, $endDate, $restaurantId, $supplierId)
            ->with(['restaurant', 'supplier', 'items.supplierProduct.product', 'goodsReceipts', 'payments']);

        if ($status) {
            $query->where('status', $status);
        }

        return $query->orderBy('order_date', 'desc')->paginate($perPage);
    }

    /**
     * Get detailed payments report list.
     */
    public function getPaymentsReport(User $user, ?string $startDate = null, ?string $endDate = null, ?string $status = null, ?int $restaurantId = null, ?int $supplierId = null, int $perPage = 15)
    {
        $query = Payment::with(['purchaseOrder.restaurant', 'purchaseOrder.supplier', 'verifiedByUser']);

        if ($user->isRestaurant()) {
            $query->whereHas('purchaseOrder', fn($q) => $q->where('restaurant_id', $user->restaurant?->id));
        } elseif ($user->isAdmin()) {
            if ($restaurantId) {
                $query->whereHas('purchaseOrder', fn($q) => $q->where('restaurant_id', $restaurantId));
            }
            if ($supplierId) {
                $query->whereHas('purchaseOrder', fn($q) => $q->where('supplier_id', $supplierId));
            }
        }

        if ($startDate) {
            $query->whereDate('payment_date', '>=', $startDate);
        }
        if ($endDate) {
            $query->whereDate('payment_date', '<=', $endDate);
        }
        if ($status) {
            $query->where('status', $status);
        }

        return $query->orderBy('payment_date', 'desc')->paginate($perPage);
    }

    /**
     * Get all matching orders for export (no pagination, role-isolated).
     */
    public function getAllOrdersForExport(User $user, ?string $startDate = null, ?string $endDate = null, ?string $status = null, ?int $restaurantId = null, ?int $supplierId = null)
    {
        $query = $this->getBasePOQuery($user, $startDate, $endDate, $restaurantId, $supplierId)
            ->with(['restaurant', 'supplier', 'items.supplierProduct.product', 'goodsReceipts', 'payments']);

        if ($status) {
            $query->where('status', $status);
        }

        return $query->orderBy('order_date', 'desc')->get();
    }

    /**
     * Get all matching payments for export (no pagination, role-isolated).
     */
    public function getAllPaymentsForExport(User $user, ?string $startDate = null, ?string $endDate = null, ?string $status = null, ?int $restaurantId = null, ?int $supplierId = null)
    {
        $query = Payment::with(['purchaseOrder.restaurant', 'purchaseOrder.supplier', 'verifiedByUser']);

        if ($user->isRestaurant()) {
            $query->whereHas('purchaseOrder', fn($q) => $q->where('restaurant_id', $user->restaurant?->id));
        } elseif ($user->isAdmin()) {
            if ($restaurantId) {
                $query->whereHas('purchaseOrder', fn($q) => $q->where('restaurant_id', $restaurantId));
            }
            if ($supplierId) {
                $query->whereHas('purchaseOrder', fn($q) => $q->where('supplier_id', $supplierId));
            }
        }

        if ($startDate) {
            $query->whereDate('payment_date', '>=', $startDate);
        }
        if ($endDate) {
            $query->whereDate('payment_date', '<=', $endDate);
        }
        if ($status) {
            $query->where('status', $status);
        }

        return $query->orderBy('payment_date', 'desc')->get();
    }

    /**
     * Generate comprehensive visual analytics dashboard data.
     */
    public function getAnalyticsReport(User $user, ?string $startDate = null, ?string $endDate = null, ?int $restaurantId = null, ?int $supplierId = null): array
    {
        // 1. Base Query for scoped POs
        $poQuery = $this->getBasePOQuery($user, $startDate, $endDate, $restaurantId, $supplierId);
        $poList = (clone $poQuery)->with(['restaurant', 'supplier', 'items.supplierProduct.product.category'])->get();
        $poIds = $poList->pluck('id')->toArray();

        $totalOrdersCount = $poList->count();
        $totalProcurementValue = round((float)$poList->sum('total_amount'), 2);

        // Payments total (paid amount)
        $paymentQuery = Payment::query()->where('status', 'PAID');
        if (!empty($poIds)) {
            $paymentQuery->whereIn('purchase_order_id', $poIds);
        } else {
            $paymentQuery->whereRaw('1 = 0');
        }
        $totalSpend = round((float)$paymentQuery->sum('amount_paid'), 2);

        // Active Partners & Catalog Counts
        $totalSuppliers = Supplier::where('is_active', true)->count();
        $totalRestaurants = \App\Models\Restaurant::where('is_active', true)->count();
        $totalProducts = Product::where('is_active', true)->count();

        $pendingApprovalCount = $poList->where('status', 'SUBMITTED')->count();
        $completedCount = $poList->where('status', 'COMPLETED')->count();
        $cancelledCount = $poList->whereIn('status', ['CANCELLED', 'REJECTED'])->count();

        // 2. PO Status Distribution
        $statusLabels = [
            'DRAFT' => ['label' => 'Draft', 'color' => '#94a3b8'],
            'SUBMITTED' => ['label' => 'Menunggu Persetujuan', 'color' => '#f59e0b'],
            'CONFIRMED' => ['label' => 'Disetujui', 'color' => '#3b82f6'],
            'PROCESSING' => ['label' => 'Diproses', 'color' => '#6366f1'],
            'SHIPPED' => ['label' => 'Dikirim', 'color' => '#8b5cf6'],
            'RECEIVED' => ['label' => 'Diterima', 'color' => '#06b6d4'],
            'COMPLETED' => ['label' => 'Selesai', 'color' => '#10b981'],
            'CANCELLED' => ['label' => 'Dibatalkan', 'color' => '#ef4444'],
            'REJECTED' => ['label' => 'Ditolak', 'color' => '#dc2626'],
        ];

        $statusCounts = [];
        foreach ($statusLabels as $stCode => $meta) {
            $statusCounts[$stCode] = 0;
        }

        foreach ($poList as $po) {
            $code = strtoupper($po->status);
            if (isset($statusCounts[$code])) {
                $statusCounts[$code]++;
            }
        }

        $statusDistribution = [];
        foreach ($statusLabels as $code => $meta) {
            $count = $statusCounts[$code];
            $pct = $totalOrdersCount > 0 ? round(($count / $totalOrdersCount) * 100, 1) : 0;
            if ($count > 0 || in_array($code, ['SUBMITTED', 'CONFIRMED', 'SHIPPED', 'COMPLETED', 'CANCELLED'])) {
                $statusDistribution[] = [
                    'status' => $code,
                    'label' => $meta['label'],
                    'count' => $count,
                    'percentage' => $pct,
                    'color' => $meta['color'],
                ];
            }
        }

        // 3. Trends over time
        $trendMap = [];
        foreach ($poList->sortBy('order_date') as $po) {
            $dateKey = $po->order_date ? substr($po->order_date, 0, 10) : ($po->created_at ? $po->created_at->format('Y-m-d') : date('Y-m-d'));
            if (!isset($trendMap[$dateKey])) {
                $trendMap[$dateKey] = [
                    'date' => $dateKey,
                    'display_date' => date('d M', strtotime($dateKey)),
                    'order_count' => 0,
                    'procurement_value' => 0,
                    'completed_value' => 0,
                ];
            }
            $trendMap[$dateKey]['order_count']++;
            $trendMap[$dateKey]['procurement_value'] += (float)$po->total_amount;
            if (in_array(strtoupper($po->status), ['RECEIVED', 'COMPLETED'])) {
                $trendMap[$dateKey]['completed_value'] += (float)$po->total_amount;
            }
        }
        $trends = array_values($trendMap);

        // 4. Supplier Performance
        $supplierAgg = [];
        foreach ($poList as $po) {
            if (!$po->supplier) continue;
            $sId = $po->supplier_id;
            if (!isset($supplierAgg[$sId])) {
                $supplierAgg[$sId] = [
                    'id' => $sId,
                    'name' => $po->supplier->name,
                    'code' => $po->supplier->code,
                    'po_count' => 0,
                    'total_amount' => 0,
                ];
            }
            $supplierAgg[$sId]['po_count']++;
            $supplierAgg[$sId]['total_amount'] += (float)$po->total_amount;
        }

        usort($supplierAgg, fn($a, $b) => $b['total_amount'] <=> $a['total_amount']);
        $supplierPerformance = array_slice($supplierAgg, 0, 6);
        foreach ($supplierPerformance as &$sp) {
            $sp['total_amount'] = round($sp['total_amount'], 2);
            $sp['avg_order_value'] = $sp['po_count'] > 0 ? round($sp['total_amount'] / $sp['po_count'], 2) : 0;
        }
        unset($sp);

        // 5. Commodity Analytics (top ordered items)
        $itemAgg = [];
        $categoryAgg = [];
        foreach ($poList as $po) {
            foreach ($po->items as $item) {
                $name = $item->item_name_snapshot ?? ($item->supplierProduct?->product?->name ?? 'Komoditas');
                $qty = (float)$item->ordered_quantity;
                $subtotal = (float)$item->subtotal_price;
                $unit = $item->unit ?? 'kg';

                if (!isset($itemAgg[$name])) {
                    $itemAgg[$name] = [
                        'name' => $name,
                        'unit' => $unit,
                        'total_quantity' => 0,
                        'total_value' => 0,
                        'order_occurrences' => 0,
                    ];
                }
                $itemAgg[$name]['total_quantity'] += $qty;
                $itemAgg[$name]['total_value'] += $subtotal;
                $itemAgg[$name]['order_occurrences']++;

                // Category grouping
                $catName = $item->supplierProduct?->product?->category?->name ?? 'Lainnya';
                if (!isset($categoryAgg[$catName])) {
                    $categoryAgg[$catName] = [
                        'category' => $catName,
                        'quantity' => 0,
                        'total_value' => 0,
                    ];
                }
                $categoryAgg[$catName]['quantity'] += $qty;
                $categoryAgg[$catName]['total_value'] += $subtotal;
            }
        }

        $topCommoditiesByQty = array_values($itemAgg);
        usort($topCommoditiesByQty, fn($a, $b) => $b['total_quantity'] <=> $a['total_quantity']);
        $topCommoditiesByQty = array_slice($topCommoditiesByQty, 0, 6);

        $topCommoditiesByValue = array_values($itemAgg);
        usort($topCommoditiesByValue, fn($a, $b) => $b['total_value'] <=> $a['total_value']);
        $topCommoditiesByValue = array_slice($topCommoditiesByValue, 0, 6);

        $categoryCommodityStats = array_values($categoryAgg);
        usort($categoryCommodityStats, fn($a, $b) => $b['total_value'] <=> $a['total_value']);

        // 6. Inventory Analytics
        $invQuery = SupplierProduct::with(['product.category', 'supplier'])->where('is_active', true);
        if ($supplierId) {
            $invQuery->where('supplier_id', $supplierId);
        }
        $inventoryProducts = $invQuery->get();

        $inStockCount = 0;
        $lowStockCount = 0;
        $outOfStockCount = 0;
        $invCategoryMap = [];

        foreach ($inventoryProducts as $sp) {
            $avail = (float)$sp->available_stock;
            $min = (float)$sp->minimum_stock;
            if ($avail <= 0) {
                $outOfStockCount++;
            } elseif ($avail <= $min) {
                $lowStockCount++;
            } else {
                $inStockCount++;
            }

            $cat = $sp->product?->category?->name ?? 'Umum';
            if (!isset($invCategoryMap[$cat])) {
                $invCategoryMap[$cat] = [
                    'name' => $cat,
                    'total_stock' => 0,
                    'product_count' => 0,
                ];
            }
            $invCategoryMap[$cat]['total_stock'] += $avail;
            $invCategoryMap[$cat]['product_count']++;
        }

        $topStockProducts = $inventoryProducts
            ->sortByDesc('available_stock')
            ->take(6)
            ->values()
            ->map(fn($sp) => [
                'id' => $sp->id,
                'name' => $sp->product?->name ?? 'Komoditas',
                'sku' => $sp->sku,
                'category_name' => $sp->product?->category?->name ?? '—',
                'supplier_name' => $sp->supplier?->name ?? '—',
                'available_stock' => (float)$sp->available_stock,
                'unit' => $sp->unit,
            ]);

        $criticalStockProducts = $inventoryProducts
            ->filter(fn($sp) => (float)$sp->available_stock <= (float)$sp->minimum_stock)
            ->sortBy('available_stock')
            ->take(8)
            ->values()
            ->map(fn($sp) => [
                'id' => $sp->id,
                'name' => $sp->product?->name ?? 'Komoditas',
                'sku' => $sp->sku,
                'category_name' => $sp->product?->category?->name ?? '—',
                'supplier_name' => $sp->supplier?->name ?? '—',
                'available_stock' => (float)$sp->available_stock,
                'minimum_stock' => (float)$sp->minimum_stock,
                'unit' => $sp->unit,
                'status' => (float)$sp->available_stock <= 0 ? 'OUT_OF_STOCK' : 'LOW_STOCK',
            ]);

        return [
            'kpi' => [
                'total_orders' => $totalOrdersCount,
                'total_procurement_value' => $totalProcurementValue,
                'total_spend' => $totalSpend,
                'total_suppliers' => $totalSuppliers,
                'total_restaurants' => $totalRestaurants,
                'total_products' => $totalProducts,
                'pending_approval_orders' => $pendingApprovalCount,
                'completed_orders' => $completedCount,
                'cancelled_orders' => $cancelledCount,
            ],
            'trends' => $trends,
            'status_distribution' => $statusDistribution,
            'supplier_performance' => $supplierPerformance,
            'inventory_analytics' => [
                'health' => [
                    'in_stock' => $inStockCount,
                    'low_stock' => $lowStockCount,
                    'out_of_stock' => $outOfStockCount,
                ],
                'top_stock' => $topStockProducts,
                'critical_stock' => $criticalStockProducts,
                'category_stock' => array_values($invCategoryMap),
            ],
            'commodity_analytics' => [
                'top_by_quantity' => $topCommoditiesByQty,
                'top_by_value' => $topCommoditiesByValue,
                'by_category' => $categoryCommodityStats,
            ],
            'recent_orders' => $poList->sortByDesc('id')->take(6)->values()->map(fn($po) => [
                'id' => $po->id,
                'po_number' => $po->po_number,
                'order_date' => $po->order_date,
                'restaurant_name' => $po->restaurant?->name ?? '—',
                'supplier_name' => $po->supplier?->name ?? '—',
                'total_amount' => (float)$po->total_amount,
                'status' => $po->status,
                'items_count' => $po->items->count(),
            ]),
        ];
    }
}


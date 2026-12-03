<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\PaymentResource;
use App\Http\Resources\PurchaseOrderResource;
use App\Models\Restaurant;
use App\Models\Supplier;
use App\Services\ExportService;
use App\Services\ReportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ReportController extends Controller
{
    public function __construct(
        protected ReportService $reportService,
        protected ExportService $exportService
    ) {}

    /**
     * Get executive summary metrics (Orders, Fulfillment, Quality, Reconciled Financials).
     */
    public function summary(Request $request): JsonResponse
    {
        $user = $request->user();

        $startDate = $request->input('start_date');
        $endDate = $request->input('end_date');
        $restaurantId = $request->filled('restaurant_id') ? (int)$request->input('restaurant_id') : null;
        $supplierId = $request->filled('supplier_id') ? (int)$request->input('supplier_id') : null;

        $summary = $this->reportService->getSummaryReport(
            $user,
            $startDate,
            $endDate,
            $restaurantId,
            $supplierId
        );

        return response()->json([
            'success' => true,
            'message' => 'Ringkasan laporan berhasil diambil.',
            'data' => $summary,
        ]);
    }

    /**
     * Get interactive visual analytics dashboard data.
     */
    public function analytics(Request $request): JsonResponse
    {
        $user = $request->user();

        $startDate = $request->input('start_date');
        $endDate = $request->input('end_date');
        $restaurantId = $request->filled('restaurant_id') ? (int)$request->input('restaurant_id') : null;
        $supplierId = $request->filled('supplier_id') ? (int)$request->input('supplier_id') : null;

        $analytics = $this->reportService->getAnalyticsReport(
            $user,
            $startDate,
            $endDate,
            $restaurantId,
            $supplierId
        );

        return response()->json([
            'success' => true,
            'message' => 'Data analitik laporan berhasil diambil.',
            'data' => $analytics,
        ]);
    }

    /**
     * Get detailed orders report table.
     */
    public function orders(Request $request): JsonResponse
    {
        $user = $request->user();

        $startDate = $request->input('start_date');
        $endDate = $request->input('end_date');
        $status = $request->input('status');
        $restaurantId = $request->filled('restaurant_id') ? (int)$request->input('restaurant_id') : null;
        $supplierId = $request->filled('supplier_id') ? (int)$request->input('supplier_id') : null;
        $perPage = (int)$request->input('per_page', 15);

        $orders = $this->reportService->getOrdersReport(
            $user,
            $startDate,
            $endDate,
            $status,
            $restaurantId,
            $supplierId,
            $perPage
        );

        return response()->json([
            'success' => true,
            'message' => 'Laporan pesanan berhasil diambil.',
            'data' => PurchaseOrderResource::collection($orders),
            'meta' => [
                'current_page' => $orders->currentPage(),
                'last_page' => $orders->lastPage(),
                'per_page' => $orders->perPage(),
                'total' => $orders->total(),
            ],
        ]);
    }

    /**
     * Get detailed payments report table.
     */
    public function payments(Request $request): JsonResponse
    {
        $user = $request->user();

        $startDate = $request->input('start_date');
        $endDate = $request->input('end_date');
        $status = $request->input('status');
        $restaurantId = $request->filled('restaurant_id') ? (int)$request->input('restaurant_id') : null;
        $supplierId = $request->filled('supplier_id') ? (int)$request->input('supplier_id') : null;
        $perPage = (int)$request->input('per_page', 15);

        $payments = $this->reportService->getPaymentsReport(
            $user,
            $startDate,
            $endDate,
            $status,
            $restaurantId,
            $supplierId,
            $perPage
        );

        return response()->json([
            'success' => true,
            'message' => 'Laporan pembayaran berhasil diambil.',
            'data' => PaymentResource::collection($payments),
            'meta' => [
                'current_page' => $payments->currentPage(),
                'last_page' => $payments->lastPage(),
                'per_page' => $payments->perPage(),
                'total' => $payments->total(),
            ],
        ]);
    }

    /**
     * Get list of partners (Restaurants & Suppliers) for filter dropdowns (Admin only).
     */
    public function partners(Request $request): JsonResponse
    {
        $user = $request->user();

        if (!$user->isAdmin()) {
            return response()->json([
                'success' => false,
                'message' => 'Akses ditolak.',
            ], 403);
        }

        $restaurants = Restaurant::where('is_active', true)->orderBy('name')->get(['id', 'name', 'code', 'phone_number']);
        $suppliers = Supplier::where('is_active', true)->orderBy('name')->get(['id', 'name', 'code', 'phone_number']);

        return response()->json([
            'success' => true,
            'data' => [
                'restaurants' => $restaurants,
                'suppliers' => $suppliers,
            ],
        ]);
    }

    /**
     * Export all matching orders to Excel (tenant isolated).
     */
    public function exportOrdersExcel(Request $request)
    {
        $user = $request->user();

        $startDate = $request->input('start_date');
        $endDate = $request->input('end_date');
        $status = $request->input('status');
        $restaurantId = $request->filled('restaurant_id') ? (int)$request->input('restaurant_id') : null;
        $supplierId = $request->filled('supplier_id') ? (int)$request->input('supplier_id') : null;

        $orders = $this->reportService->getAllOrdersForExport(
            $user,
            $startDate,
            $endDate,
            $status,
            $restaurantId,
            $supplierId
        );

        $filterMeta = [
            'start_date' => $startDate,
            'end_date' => $endDate,
            'status' => $status,
        ];

        $excelBinary = $this->exportService->generateOrdersReportExcel($orders, $filterMeta);
        $dateSuffix = date('Ymd_His');
        $filename = "Laporan_Pesanan_{$dateSuffix}.xlsx";

        return response($excelBinary, 200, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
            'Cache-Control' => 'no-cache, private',
        ]);
    }

    /**
     * Export all matching payments to Excel (tenant isolated).
     */
    public function exportPaymentsExcel(Request $request)
    {
        $user = $request->user();

        $startDate = $request->input('start_date');
        $endDate = $request->input('end_date');
        $status = $request->input('status');
        $restaurantId = $request->filled('restaurant_id') ? (int)$request->input('restaurant_id') : null;
        $supplierId = $request->filled('supplier_id') ? (int)$request->input('supplier_id') : null;

        $payments = $this->reportService->getAllPaymentsForExport(
            $user,
            $startDate,
            $endDate,
            $status,
            $restaurantId,
            $supplierId
        );

        $filterMeta = [
            'start_date' => $startDate,
            'end_date' => $endDate,
            'status' => $status,
        ];

        $excelBinary = $this->exportService->generatePaymentsReportExcel($payments, $filterMeta);
        $dateSuffix = date('Ymd_His');
        $filename = "Laporan_Pembayaran_{$dateSuffix}.xlsx";

        return response($excelBinary, 200, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
            'Cache-Control' => 'no-cache, private',
        ]);
    }
}


<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StorePurchaseOrderRequest;
use App\Http\Resources\PurchaseOrderResource;
use App\Models\PurchaseOrder;
use App\Services\ExportService;
use App\Services\PurchaseOrderService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PurchaseOrderController extends Controller
{
    public function __construct(
        protected PurchaseOrderService $poService,
        protected ExportService $exportService
    ) {}

    /**
     * List purchase orders filtered by user's role and tenant.
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = PurchaseOrder::with(['restaurant', 'supplier', 'items.supplierProduct']);

        if ($user->isRestaurant()) {
            $query->where('restaurant_id', $user->restaurant?->id);
        } elseif ($user->isAdmin()) {
            if ($request->filled('restaurant_id')) {
                $query->where('restaurant_id', $request->input('restaurant_id'));
            }
            if ($request->filled('supplier_id')) {
                $query->where('supplier_id', $request->input('supplier_id'));
            }
        }

        // Search by PO number, notes, item, restaurant name, or supplier name
        if ($request->filled('q')) {
            $q = $request->input('q');
            $query->where(function ($sub) use ($q) {
                $sub->where('po_number', 'LIKE', "%{$q}%")
                    ->orWhere('notes', 'LIKE', "%{$q}%")
                    ->orWhereHas('items', fn($i) => $i->where('item_name_snapshot', 'LIKE', "%{$q}%"))
                    ->orWhereHas('restaurant', fn($r) => $r->where('name', 'LIKE', "%{$q}%"))
                    ->orWhereHas('supplier', fn($s) => $s->where('name', 'LIKE', "%{$q}%"));
            });
        }

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        if ($request->filled('start_date')) {
            $query->whereDate('order_date', '>=', $request->input('start_date'));
        }

        if ($request->filled('end_date')) {
            $query->whereDate('order_date', '<=', $request->input('end_date'));
        }

        $perPage = (int)$request->input('per_page', 15);
        $orders = $query->orderByRaw("CASE WHEN status = 'SUBMITTED' THEN 0 ELSE 1 END, id DESC")->paginate($perPage);

        $pendingCount = PurchaseOrder::where('status', 'SUBMITTED')
            ->when($user->isRestaurant(), fn($q) => $q->where('restaurant_id', $user->restaurant?->id))
            ->count();

        return response()->json([
            'success' => true,
            'message' => 'Daftar purchase order berhasil diambil.',
            'data' => PurchaseOrderResource::collection($orders),
            'meta' => [
                'current_page' => $orders->currentPage(),
                'last_page' => $orders->lastPage(),
                'per_page' => $orders->perPage(),
                'total' => $orders->total(),
                'pending_count' => $pendingCount,
            ],
        ]);
    }

    /**
     * Show PO detail with items.
     */
    public function show(int $id, Request $request): JsonResponse
    {
        $user = $request->user();
        $order = PurchaseOrder::with([
            'restaurant',
            'supplier',
            'items.supplierProduct.product',
            'confirmation',
            'shipments.items',
            'goodsReceipts.items',
            'payments.proofs'
        ])->findOrFail($id);

        // Strict role and ownership check
        if ($user->isRestaurant() && $order->restaurant_id !== $user->restaurant?->id) {
            return response()->json([
                'success' => false,
                'message' => 'Akses ditolak. Anda tidak berhak melihat data Purchase Order milik restoran lain.',
            ], 403);
        }

        return response()->json([
            'success' => true,
            'message' => 'Detail purchase order berhasil diambil.',
            'data' => new PurchaseOrderResource($order),
        ]);
    }

    /**
     * Store new purchase order.
     */
    public function store(StorePurchaseOrderRequest $request): JsonResponse
    {
        $po = $this->poService->createOrder(
            $request->validated(),
            $request->user()
        );

        return response()->json([
            'success' => true,
            'message' => "Purchase Order {$po->po_number} berhasil dibuat.",
            'data' => new PurchaseOrderResource($po),
        ], 201);
    }

    /**
     * Submit a draft purchase order.
     */
    public function submitDraft(int $id, Request $request): JsonResponse
    {
        $user = $request->user();
        if ($user->isRestaurant()) {
            $poCheck = PurchaseOrder::findOrFail($id);
            if ($poCheck->restaurant_id !== $user->restaurant?->id) {
                return response()->json([
                    'success' => false,
                    'message' => 'Akses ditolak. Anda tidak berhak mengelola Purchase Order milik restoran lain.',
                ], 403);
            }
        }

        $po = $this->poService->submitDraft($id, $user);

        return response()->json([
            'success' => true,
            'message' => "Purchase Order {$po->po_number} berhasil dikirim ke supplier.",
            'data' => new PurchaseOrderResource($po),
        ]);
    }

    /**
     * Cancel purchase order.
     */
    public function cancel(int $id, Request $request): JsonResponse
    {
        $user = $request->user();
        $poCheck = PurchaseOrder::findOrFail($id);

        if ($user->isRestaurant()) {
            if ($poCheck->restaurant_id !== $user->restaurant?->id) {
                return response()->json([
                    'success' => false,
                    'message' => 'Akses ditolak. Anda tidak berhak membatalkan Purchase Order milik restoran lain.',
                ], 403);
            }
            if (!in_array($poCheck->status, ['DRAFT', 'SUBMITTED'], true)) {
                return response()->json([
                    'success' => false,
                    'message' => 'Akses ditolak. Restoran hanya dapat membatalkan pesanan yang berstatus DRAFT atau SUBMITTED.',
                ], 403);
            }
        } elseif ($user->isAdmin()) {
            if ($poCheck->status === 'CONFIRMED') {
                $request->validate([
                    'reason' => 'required|string|min:3|max:1000',
                ], [
                    'reason.required' => 'Alasan pembatalan pesanan terkonfirmasi wajib diisi.',
                    'reason.min' => 'Alasan pembatalan minimal 3 karakter.',
                ]);
            }
        }

        $reason = $request->input('reason');
        $po = $this->poService->cancelOrder($id, $user, $reason);

        return response()->json([
            'success' => true,
            'message' => "Purchase Order {$po->po_number} berhasil dibatalkan.",
            'data' => new PurchaseOrderResource($po),
        ]);
    }

    /**
     * Confirm purchase order by supplier.
     */
    public function confirm(int $id, Request $request): JsonResponse
    {
        $user = $request->user();

        if (!$user->isAdmin()) {
            return response()->json([
                'success' => false,
                'message' => 'Akses ditolak. Hanya Admin yang dapat mengonfirmasi pesanan pembelian.',
            ], 403);
        }

        $request->validate([
            'notes' => 'nullable|string|max:1000',
            'items' => 'nullable|array',
            'items.*.id' => 'required_with:items|integer',
            'items.*.confirmed_quantity' => 'required_with:items|numeric|min:0',
        ]);

        $notes = $request->input('notes');
        $items = $request->input('items');
        $po = $this->poService->confirmOrderBySupplier($id, $user, $notes, $items);

        return response()->json([
            'success' => true,
            'message' => "Purchase Order {$po->po_number} berhasil dikonfirmasi oleh supplier.",
            'data' => new PurchaseOrderResource($po),
        ]);
    }

    /**
     * Reject purchase order by supplier.
     */
    public function reject(int $id, Request $request): JsonResponse
    {
        $user = $request->user();

        if (!$user->isAdmin()) {
            return response()->json([
                'success' => false,
                'message' => 'Akses ditolak. Hanya Admin yang dapat menolak pesanan pembelian.',
            ], 403);
        }

        $request->validate([
            'reason' => 'required|string|min:3|max:1000',
        ], [
            'reason.required' => 'Alasan penolakan pesanan wajib diisi.',
            'reason.min' => 'Alasan penolakan minimal 3 karakter.',
        ]);

        $reason = $request->input('reason');
        $po = $this->poService->rejectOrderBySupplier($id, $user, $reason);

        return response()->json([
            'success' => true,
            'message' => "Purchase Order {$po->po_number} telah ditolak.",
            'data' => new PurchaseOrderResource($po),
        ]);
    }

    /**
     * Ship purchase order and create Surat Jalan.
     */
    public function ship(int $id, Request $request): JsonResponse
    {
        $user = $request->user();

        if (!$user->isAdmin()) {
            return response()->json([
                'success' => false,
                'message' => 'Akses ditolak. Hanya Admin yang dapat memproses pengiriman pesanan.',
            ], 403);
        }

        $validated = $request->validate([
            'shipping_date' => 'nullable|date',
            'driver_name' => 'nullable|string|max:100',
            'vehicle_number' => 'nullable|string|max:50',
            'courier_name' => 'nullable|string|max:100',
            'shipping_notes' => 'nullable|string|max:1000',
            'notes' => 'nullable|string|max:1000',
        ]);

        $shipment = $this->poService->shipOrder($id, $user, $validated);

        return response()->json([
            'success' => true,
            'message' => "Pesanan berhasil diproses untuk pengiriman dengan Surat Jalan {$shipment->shipment_number}.",
            'data' => [
                'shipment_id' => $shipment->id,
                'shipment_number' => $shipment->shipment_number,
                'shipping_date' => $shipment->shipping_date,
                'driver_name' => $shipment->driver_name,
                'vehicle_number' => $shipment->vehicle_number,
                'status' => $shipment->status,
            ],
        ]);
    }

    /**
     * Export Purchase Order detail to PDF.
     */
    public function exportPdf(int $id, Request $request)
    {
        $user = $request->user();
        $order = PurchaseOrder::with([
            'restaurant',
            'supplier',
            'items.supplierProduct.product',
            'confirmation.confirmedByUser',
        ])->findOrFail($id);

        if ($user->isRestaurant() && $order->restaurant_id !== $user->restaurant?->id) {
            return response()->json([
                'success' => false,
                'message' => 'Akses ditolak. Anda tidak berhak mengunduh data Purchase Order milik restoran lain.',
            ], 403);
        }

        $pdfBinary = $this->exportService->generatePurchaseOrderPdf($order);
        $cleanPo = ExportService::sanitizeFilename($order->po_number);
        $filename = "PO-{$cleanPo}.pdf";

        return response($pdfBinary, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
            'Cache-Control' => 'no-cache, private',
        ]);
    }

    /**
     * Export Purchase Order detail to Excel.
     */
    public function exportExcel(int $id, Request $request)
    {
        $user = $request->user();
        $order = PurchaseOrder::with([
            'restaurant',
            'supplier',
            'items.supplierProduct.product',
            'confirmation.confirmedByUser',
        ])->findOrFail($id);

        if ($user->isRestaurant() && $order->restaurant_id !== $user->restaurant?->id) {
            return response()->json([
                'success' => false,
                'message' => 'Akses ditolak. Anda tidak berhak mengunduh data Purchase Order milik restoran lain.',
            ], 403);
        }

        $excelBinary = $this->exportService->generatePurchaseOrderExcel($order);
        $cleanPo = ExportService::sanitizeFilename($order->po_number);
        $filename = "PO-{$cleanPo}.xlsx";

        return response($excelBinary, 200, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
            'Cache-Control' => 'no-cache, private',
        ]);
    }

    /**
     * Quick confirm a SUBMITTED purchase order (Admin only).
     */
    public function quickConfirm(int $id, Request $request): JsonResponse
    {
        $user = $request->user();
        if (!$user->isAdmin()) {
            return response()->json([
                'success' => false,
                'message' => 'Akses ditolak. Hanya Admin yang dapat melakukan konfirmasi cepat.',
            ], 403);
        }

        $po = $this->poService->quickConfirmOrder($id, $user);

        return response()->json([
            'success' => true,
            'message' => "Purchase Order {$po->po_number} berhasil disetujui sesuai permintaan.",
            'data' => new PurchaseOrderResource($po),
        ]);
    }

    /**
     * Bulk confirm selected SUBMITTED purchase orders sequentially (Admin only).
     */
    public function bulkConfirm(Request $request): JsonResponse
    {
        $user = $request->user();
        if (!$user->isAdmin()) {
            return response()->json([
                'success' => false,
                'message' => 'Akses ditolak. Hanya Admin yang dapat melakukan konfirmasi massal.',
            ], 403);
        }

        $validated = $request->validate([
            'ids' => 'required|array|min:1',
            'ids.*' => 'integer|exists:purchase_orders,id',
        ]);

        $result = $this->poService->bulkConfirmOrders($validated['ids'], $user);

        $confirmedCount = count($result['confirmed']);
        $skippedCount = count($result['skipped']);

        return response()->json([
            'success' => true,
            'message' => "Konfirmasi massal selesai: {$confirmedCount} disetujui, {$skippedCount} dilewati.",
            'data' => $result,
        ]);
    }

    /**
     * Get items from an existing PO for reordering with latest catalog prices.
     */
    public function reorder(int $id, Request $request): JsonResponse
    {
        $user = $request->user();
        $order = PurchaseOrder::findOrFail($id);

        if ($user->isRestaurant() && $order->restaurant_id !== $user->restaurant?->id) {
            return response()->json([
                'success' => false,
                'message' => 'Akses ditolak. Anda tidak berhak menyalin Purchase Order milik restoran lain.',
            ], 403);
        }

        $result = $this->poService->getReorderItems($id, $user);

        return response()->json([
            'success' => true,
            'message' => 'Data item pesan ulang berhasil disiapkan.',
            'data' => $result,
        ]);
    }
}


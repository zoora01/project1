<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreGoodsReceiptRequest;
use App\Http\Resources\GoodsReceiptResource;
use App\Models\GoodsReceipt;
use App\Models\Shipment;
use App\Services\GoodsReceiptService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class GoodsReceiptController extends Controller
{
    public function __construct(
        protected GoodsReceiptService $goodsReceiptService
    ) {}

    /**
     * List goods receipts filtered by role.
     * RESTAURANT: receipts on POs belonging to their restaurant account.
     * SUPPLIER: receipts on POs belonging to their supplier account.
     * ADMIN: all receipts, optional filters.
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = GoodsReceipt::with([
            'purchaseOrder.restaurant',
            'purchaseOrder.supplier',
            'shipment',
            'receivedByUser',
            'items.purchaseOrderItem',
        ]);

        if ($user->isRestaurant()) {
            $query->whereHas('purchaseOrder', fn($q) => $q->where('restaurant_id', $user->restaurant?->id));
        } elseif ($user->isAdmin()) {
            if ($request->filled('restaurant_id')) {
                $query->whereHas('purchaseOrder', fn($q) => $q->where('restaurant_id', $request->input('restaurant_id')));
            }
            if ($request->filled('supplier_id')) {
                $query->whereHas('purchaseOrder', fn($q) => $q->where('supplier_id', $request->input('supplier_id')));
            }
        }

        if ($request->filled('condition')) {
            $query->where('overall_condition', $request->input('condition'));
        }

        if ($request->filled('po_id')) {
            $query->where('purchase_order_id', $request->input('po_id'));
        }

        if ($request->filled('q')) {
            $q = $request->input('q');
            $query->where(function ($sub) use ($q) {
                $sub->where('gr_number', 'LIKE', "%{$q}%")
                    ->orWhereHas('purchaseOrder', fn($pq) => $pq->where('po_number', 'LIKE', "%{$q}%"))
                    ->orWhereHas('shipment', fn($sq) => $sq->where('shipment_number', 'LIKE', "%{$q}%"));
            });
        }

        $perPage = (int)$request->input('per_page', 15);
        $receipts = $query->orderBy('id', 'desc')->paginate($perPage);

        return response()->json([
            'success' => true,
            'message' => 'Daftar penerimaan barang berhasil diambil.',
            'data' => GoodsReceiptResource::collection($receipts),
            'meta' => [
                'current_page' => $receipts->currentPage(),
                'last_page' => $receipts->lastPage(),
                'per_page' => $receipts->perPage(),
                'total' => $receipts->total(),
            ],
        ]);
    }

    /**
     * Get arrived shipments pending receipt (Restaurant & Admin).
     */
    public function pendingShipments(Request $request): JsonResponse
    {
        $user = $request->user();

        if (!$user->isRestaurant() && !$user->isAdmin()) {
            return response()->json([
                'success' => false,
                'message' => 'Akses ditolak. Hanya restoran yang dapat melihat daftar pengiriman yang perlu diterima.',
            ], 403);
        }

        $shipments = $this->goodsReceiptService->getPendingShipmentsForReceipt($user);

        return response()->json([
            'success' => true,
            'message' => 'Daftar pengiriman tiba yang belum diterima berhasil diambil.',
            'data' => $shipments,
        ]);
    }

    /**
     * Show goods receipt detail. Enforces ownership.
     */
    public function show(int $id, Request $request): JsonResponse
    {
        $user = $request->user();
        $receipt = GoodsReceipt::with([
            'purchaseOrder.restaurant',
            'purchaseOrder.supplier',
            'shipment',
            'receivedByUser',
            'items.purchaseOrderItem',
        ])->findOrFail($id);

        $po = $receipt->purchaseOrder;

        if ($user->isRestaurant() && $po->restaurant_id !== $user->restaurant?->id) {
            return response()->json([
                'success' => false,
                'message' => 'Akses ditolak. Anda tidak berhak melihat penerimaan barang milik restoran lain.',
            ], 403);
        }

        return response()->json([
            'success' => true,
            'message' => 'Detail penerimaan barang berhasil diambil.',
            'data' => new GoodsReceiptResource($receipt),
        ]);
    }

    /**
     * Store new goods receipt (Restaurant / Admin only).
     */
    public function store(StoreGoodsReceiptRequest $request): JsonResponse
    {
        $user = $request->user();

        // Enforce restaurant ownership
        if ($user->isRestaurant()) {
            $shipment = Shipment::with('purchaseOrder')->find($request->input('shipment_id'));
            if ($shipment && $shipment->purchaseOrder?->restaurant_id !== $user->restaurant?->id) {
                return response()->json([
                    'success' => false,
                    'message' => 'Akses ditolak. Anda tidak berhak mencatat penerimaan pengiriman milik restoran lain.',
                ], 403);
            }
        }

        try {
            $receipt = $this->goodsReceiptService->createGoodsReceipt(
                $request->validated(),
                $user
            );

            return response()->json([
                'success' => true,
                'message' => "Penerimaan barang {$receipt->gr_number} berhasil dicatat.",
                'data' => new GoodsReceiptResource($receipt),
            ], 201);
        } catch (ValidationException $e) {
            return response()->json([
                'success' => false,
                'message' => 'Validasi penerimaan barang gagal.',
                'errors' => $e->errors(),
            ], 422);
        }
    }
}

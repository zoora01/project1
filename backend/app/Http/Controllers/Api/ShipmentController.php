<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreShipmentRequest;
use App\Http\Resources\ShipmentResource;
use App\Models\PurchaseOrder;
use App\Models\Shipment;
use App\Services\ShipmentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class ShipmentController extends Controller
{
    public function __construct(
        protected ShipmentService $shipmentService
    ) {}

    /**
     * List shipments filtered by role.
     * SUPPLIER: shipments on POs belonging to their supplier account.
     * RESTAURANT: shipments on POs belonging to their restaurant account.
     * ADMIN: all shipments, optional filters.
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = Shipment::with([
            'purchaseOrder.restaurant',
            'purchaseOrder.supplier',
            'items.purchaseOrderItem',
        ]);

        if ($user->isRestaurant()) {
            $query->whereHas('purchaseOrder', fn($q) => $q->where('restaurant_id', $user->restaurant?->id));
        } elseif ($user->isAdmin()) {
            if ($request->filled('supplier_id')) {
                $query->whereHas('purchaseOrder', fn($q) => $q->where('supplier_id', $request->input('supplier_id')));
            }
            if ($request->filled('restaurant_id')) {
                $query->whereHas('purchaseOrder', fn($q) => $q->where('restaurant_id', $request->input('restaurant_id')));
            }
        }

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        if ($request->filled('po_id')) {
            $query->where('purchase_order_id', $request->input('po_id'));
        }

        if ($request->filled('q')) {
            $q = $request->input('q');
            $query->where(function ($sub) use ($q) {
                $sub->where('shipment_number', 'LIKE', "%{$q}%")
                    ->orWhere('courier_name', 'LIKE', "%{$q}%")
                    ->orWhere('tracking_number', 'LIKE', "%{$q}%")
                    ->orWhereHas('purchaseOrder', fn($pq) => $pq->where('po_number', 'LIKE', "%{$q}%"));
            });
        }

        $perPage = (int)$request->input('per_page', 15);
        $shipments = $query->orderBy('id', 'desc')->paginate($perPage);

        return response()->json([
            'success' => true,
            'message' => 'Daftar pengiriman berhasil diambil.',
            'data' => ShipmentResource::collection($shipments),
            'meta' => [
                'current_page' => $shipments->currentPage(),
                'last_page' => $shipments->lastPage(),
                'per_page' => $shipments->perPage(),
                'total' => $shipments->total(),
            ],
        ]);
    }

    /**
     * Show shipment detail. Enforces ownership.
     */
    public function show(int $id, Request $request): JsonResponse
    {
        $user = $request->user();
        $shipment = Shipment::with([
            'purchaseOrder.restaurant',
            'purchaseOrder.supplier',
            'items.purchaseOrderItem',
        ])->findOrFail($id);

        $po = $shipment->purchaseOrder;

        if ($user->isRestaurant() && $po->restaurant_id !== $user->restaurant?->id) {
            return response()->json([
                'success' => false,
                'message' => 'Akses ditolak. Anda tidak berhak melihat pengiriman milik restoran lain.',
            ], 403);
        }

        return response()->json([
            'success' => true,
            'message' => 'Detail pengiriman berhasil diambil.',
            'data' => new ShipmentResource($shipment),
        ]);
    }

    /**
     * Get confirmed/processing POs ready to be shipped (Supplier only).
     */
    public function readyOrders(Request $request): JsonResponse
    {
        $user = $request->user();

        if (!$user->isAdmin()) {
            return response()->json([
                'success' => false,
                'message' => 'Akses ditolak. Hanya Admin yang dapat melihat daftar PO siap kirim.',
            ], 403);
        }

        $orders = $this->shipmentService->getConfirmedOrdersForShipment($user);

        return response()->json([
            'success' => true,
            'message' => 'Daftar Purchase Order siap kirim berhasil diambil.',
            'data' => $orders,
        ]);
    }

    /**
     * Create a new shipment (Supplier/Admin only).
     */
    public function store(StoreShipmentRequest $request): JsonResponse
    {
        $user = $request->user();

        try {
            $shipment = $this->shipmentService->createShipment(
                $request->validated(),
                $request->user()
            );

            return response()->json([
                'success' => true,
                'message' => "Pengiriman {$shipment->shipment_number} berhasil dibuat.",
                'data' => new ShipmentResource($shipment),
            ], 201);
        } catch (ValidationException $e) {
            return response()->json([
                'success' => false,
                'message' => 'Validasi pengiriman gagal.',
                'errors' => $e->errors(),
            ], 422);
        }
    }

    /**
     * Dispatch shipment: PREPARING -> IN_TRANSIT. Supplier/Admin only.
     */
    public function dispatch(int $id, Request $request): JsonResponse
    {
        $user = $request->user();

        if (!$user->isAdmin()) {
            return response()->json([
                'success' => false,
                'message' => 'Akses ditolak. Hanya Admin yang dapat memberangkatkan pengiriman.',
            ], 403);
        }

        $shipment = Shipment::with('purchaseOrder')->find($id);

        try {
            $shipment = $this->shipmentService->dispatchShipment($id, $user);

            return response()->json([
                'success' => true,
                'message' => "Pengiriman {$shipment->shipment_number} telah diberangkatkan (IN_TRANSIT).",
                'data' => new ShipmentResource($shipment),
            ]);
        } catch (ValidationException $e) {
            return response()->json([
                'success' => false,
                'message' => 'Transisi status gagal.',
                'errors' => $e->errors(),
            ], 422);
        }
    }

    /**
     * Mark shipment as arrived: IN_TRANSIT -> ARRIVED. Supplier/Admin only.
     */
    public function arrive(int $id, Request $request): JsonResponse
    {
        $user = $request->user();

        if (!$user->isAdmin()) {
            return response()->json([
                'success' => false,
                'message' => 'Akses ditolak. Hanya Admin yang dapat menandai pengiriman tiba.',
            ], 403);
        }

        $shipment = Shipment::with('purchaseOrder')->find($id);
        if (!$shipment) {
            return response()->json([
                'success' => false,
                'message' => 'Pengiriman tidak ditemukan.',
            ], 404);
        }

        try {
            $shipment = $this->shipmentService->arriveShipment($id, $user);

            return response()->json([
                'success' => true,
                'message' => "Pengiriman {$shipment->shipment_number} telah tiba di lokasi.",
                'data' => new ShipmentResource($shipment),
            ]);
        } catch (ValidationException $e) {
            return response()->json([
                'success' => false,
                'message' => 'Transisi status gagal.',
                'errors' => $e->errors(),
            ], 422);
        }
    }
}

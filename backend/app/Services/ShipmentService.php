<?php

namespace App\Services;

use App\Models\ActivityLog;
use App\Models\Notification;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use App\Models\Shipment;
use App\Models\ShipmentItem;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ShipmentService
{
    public function __construct(
        protected InventoryService $inventoryService
    ) {}

    /**
     * Create a shipment for a confirmed or in-process Purchase Order.
     */
    public function createShipment(array $data, User $user): Shipment
    {
        return DB::transaction(function () use ($data, $user) {
            /** @var PurchaseOrder $po */
            $po = PurchaseOrder::with(['items.supplierProduct', 'restaurant', 'supplier'])
                ->lockForUpdate()
                ->findOrFail($data['purchase_order_id']);

            // Ownership check
            if (!$user->isAdmin()) {
                throw ValidationException::withMessages([
                    'authorization' => ['Hanya Admin yang memiliki hak untuk membuat pengiriman.']
                ]);
            }

            // Status check
            if (!in_array($po->status, ['CONFIRMED', 'PROCESSING'], true)) {
                throw ValidationException::withMessages([
                    'purchase_order_id' => [
                        "Pengiriman hanya dapat dibuat dari Purchase Order berstatus CONFIRMED atau PROCESSING. Status saat ini: {$po->status}."
                    ]
                ]);
            }

            $validatedItems = [];
            $requestedItems = collect($data['items']);

            foreach ($po->items as $poi) {
                $itemInput = $requestedItems->firstWhere('purchase_order_item_id', $poi->id);
                if (!$itemInput) {
                    continue;
                }

                $shippedQty = (float)$itemInput['shipped_quantity'];
                if ($shippedQty <= 0) {
                    continue;
                }

                $approvedQty = $poi->confirmed_quantity !== null
                    ? (float)$poi->confirmed_quantity
                    : (float)$poi->ordered_quantity;

                // Previously shipped across existing shipments (PREPARING, IN_TRANSIT, ARRIVED)
                $prevShipped = (float)ShipmentItem::where('purchase_order_item_id', $poi->id)
                    ->whereHas('shipment', fn($s) => $s->whereIn('status', ['PREPARING', 'IN_TRANSIT', 'ARRIVED']))
                    ->sum('shipped_quantity');

                $remainingQty = max(0, round($approvedQty - $prevShipped, 2));

                if (round($shippedQty, 2) > $remainingQty) {
                    throw ValidationException::withMessages([
                        'items' => [
                            "Kuantitas kirim untuk '{$poi->item_name_snapshot}' ({$shippedQty} {$poi->unit}) melebihi sisa pesanan yang dapat dikirim ({$remainingQty} {$poi->unit})."
                        ]
                    ]);
                }

                $validatedItems[] = [
                    'poi' => $poi,
                    'shipped_quantity' => $shippedQty,
                ];
            }

            if (empty($validatedItems)) {
                throw ValidationException::withMessages([
                    'items' => ['Harus ada minimal satu item dengan kuantitas kirim lebih besar dari 0.']
                ]);
            }

            // Generate sequential shipment number (SHP/YYYYMMDD/XXXX)
            $datePrefix = 'SHP/' . date('Ymd') . '/';
            $lastShp = Shipment::where('shipment_number', 'LIKE', "{$datePrefix}%")
                ->orderBy('id', 'desc')
                ->lockForUpdate()
                ->first();

            $nextSeq = 1;
            if ($lastShp && preg_match('/\/(\d+)$/', $lastShp->shipment_number, $matches)) {
                $nextSeq = ((int)$matches[1]) + 1;
            }
            $shipmentNumber = sprintf('%s%04d', $datePrefix, $nextSeq);

            $initialStatus = $data['status'] ?? 'PREPARING';

            // Create Shipment Header
            $shipment = Shipment::create([
                'shipment_number' => $shipmentNumber,
                'purchase_order_id' => $po->id,
                'shipping_date' => $data['shipping_date'],
                'courier_name' => $data['courier_name'],
                'vehicle_number' => $data['vehicle_number'] ?? null,
                'driver_name' => $data['driver_name'] ?? null,
                'tracking_number' => $data['tracking_number'] ?? null,
                'estimated_arrival' => $data['estimated_arrival'] ?? null,
                'status' => $initialStatus,
                'shipping_notes' => $data['shipping_notes'] ?? null,
            ]);

            // Create Shipment Items
            foreach ($validatedItems as $vItem) {
                /** @var PurchaseOrderItem $poi */
                $poi = $vItem['poi'];
                $shippedQty = $vItem['shipped_quantity'];

                ShipmentItem::create([
                    'shipment_id' => $shipment->id,
                    'purchase_order_item_id' => $poi->id,
                    'shipped_quantity' => $shippedQty,
                ]);

                // If created directly in IN_TRANSIT, deduct inventory immediately
                if ($initialStatus === 'IN_TRANSIT') {
                    $this->inventoryService->deductShippedStock(
                        $poi->supplier_product_id,
                        $shippedQty,
                        $shipmentNumber,
                        $user->id,
                        "Pengiriman barang ke restoran via {$shipment->courier_name} (PO: {$po->po_number})"
                    );
                }
            }

            // Update Purchase Order status
            $this->updatePurchaseOrderStatusAfterShipment($po);

            // Audit log
            ActivityLog::create([
                'user_id' => $user->id,
                'action' => 'CREATE_SHIPMENT',
                'subject_type' => Shipment::class,
                'subject_id' => $shipment->id,
                'old_values' => null,
                'new_values' => [
                    'shipment_number' => $shipmentNumber,
                    'po_number' => $po->po_number,
                    'status' => $initialStatus,
                    'items_count' => count($validatedItems),
                ],
                'ip_address' => request()->ip(),
                'user_agent' => request()->userAgent(),
            ]);

            // Notify restaurant if already in transit
            if ($initialStatus === 'IN_TRANSIT' && $po->restaurant?->user_id) {
                Notification::create([
                    'user_id' => $po->restaurant->user_id,
                    'title' => 'Pengiriman Sedang Dalam Perjalanan',
                    'message' => "Pengiriman {$shipment->shipment_number} untuk PO {$po->po_number} sedang dalam perjalanan via {$shipment->courier_name}.",
                    'type' => 'INFO',
                    'action_url' => '/shipments',
                    'is_read' => false,
                ]);
            }

            return $shipment->fresh(['purchaseOrder.restaurant', 'purchaseOrder.supplier', 'items.purchaseOrderItem']);
        });
    }

    /**
     * Dispatch shipment (PREPARING -> IN_TRANSIT). Deducts stock and notifies restaurant.
     */
    public function dispatchShipment(int $shipmentId, User $user): Shipment
    {
        return DB::transaction(function () use ($shipmentId, $user) {
            /** @var Shipment $shipment */
            $shipment = Shipment::with([
                'purchaseOrder.restaurant',
                'purchaseOrder.supplier',
                'items.purchaseOrderItem.supplierProduct'
            ])
                ->lockForUpdate()
                ->findOrFail($shipmentId);

            $po = $shipment->purchaseOrder;

            // Ownership check
            if (!$user->isAdmin()) {
                throw ValidationException::withMessages([
                    'authorization' => ['Hanya Admin yang memiliki hak untuk memberangkatkan pengiriman PO.']
                ]);
            }

            if ($shipment->status !== 'PREPARING') {
                throw ValidationException::withMessages([
                    'status' => ["Pengiriman berstatus {$shipment->status} tidak dapat diberangkatkan. Hanya pengiriman PREPARING yang dapat diberangkatkan."]
                ]);
            }

            // Deduct stock for each shipment item
            foreach ($shipment->items as $item) {
                $poi = $item->purchaseOrderItem;
                if ($poi) {
                    $this->inventoryService->deductShippedStock(
                        $poi->supplier_product_id,
                        (float)$item->shipped_quantity,
                        $shipment->shipment_number,
                        $user->id,
                        "Pengiriman barang ke restoran via {$shipment->courier_name} (PO: {$po->po_number})"
                    );
                }
            }

            $shipment->status = 'IN_TRANSIT';
            $shipment->save();

            // Update Purchase Order status
            $this->updatePurchaseOrderStatusAfterShipment($po);

            // Audit log
            ActivityLog::create([
                'user_id' => $user->id,
                'action' => 'DISPATCH_SHIPMENT',
                'subject_type' => Shipment::class,
                'subject_id' => $shipment->id,
                'old_values' => ['status' => 'PREPARING'],
                'new_values' => ['status' => 'IN_TRANSIT'],
                'ip_address' => request()->ip(),
                'user_agent' => request()->userAgent(),
            ]);

            // Notify restaurant
            if ($po->restaurant?->user_id) {
                Notification::create([
                    'user_id' => $po->restaurant->user_id,
                    'title' => 'Pengiriman Sedang Dalam Perjalanan',
                    'message' => "Pengiriman {$shipment->shipment_number} untuk PO {$po->po_number} sedang dalam perjalanan via {$shipment->courier_name}.",
                    'type' => 'INFO',
                    'action_url' => '/shipments',
                    'is_read' => false,
                ]);
            }

            return $shipment->fresh(['purchaseOrder.restaurant', 'purchaseOrder.supplier', 'items.purchaseOrderItem']);
        });
    }

    /**
     * Mark shipment as arrived at destination (IN_TRANSIT -> ARRIVED).
     */
    public function arriveShipment(int $shipmentId, User $user): Shipment
    {
        return DB::transaction(function () use ($shipmentId, $user) {
            /** @var Shipment $shipment */
            $shipment = Shipment::with(['purchaseOrder.restaurant', 'purchaseOrder.supplier', 'items.purchaseOrderItem'])
                ->lockForUpdate()
                ->findOrFail($shipmentId);

            $po = $shipment->purchaseOrder;

            // Ownership check
            if (!$user->isAdmin()) {
                throw ValidationException::withMessages([
                    'authorization' => ['Hanya Admin yang memiliki hak untuk mengubah status pengiriman PO.']
                ]);
            }

            if ($shipment->status !== 'IN_TRANSIT') {
                throw ValidationException::withMessages([
                    'status' => ["Pengiriman berstatus {$shipment->status} tidak dapat ditandai tiba. Hanya pengiriman IN_TRANSIT yang dapat ditandai tiba."]
                ]);
            }

            $shipment->status = 'ARRIVED';
            $shipment->save();

            // Audit log
            ActivityLog::create([
                'user_id' => $user->id,
                'action' => 'SHIPMENT_ARRIVED',
                'subject_type' => Shipment::class,
                'subject_id' => $shipment->id,
                'old_values' => ['status' => 'IN_TRANSIT'],
                'new_values' => ['status' => 'ARRIVED'],
                'ip_address' => request()->ip(),
                'user_agent' => request()->userAgent(),
            ]);

            // Notify restaurant
            if ($po->restaurant?->user_id) {
                Notification::create([
                    'user_id' => $po->restaurant->user_id,
                    'title' => 'Pengiriman Telah Tiba di Lokasi',
                    'message' => "Pengiriman {$shipment->shipment_number} untuk PO {$po->po_number} telah tiba di lokasi pengantaran.",
                    'type' => 'SUCCESS',
                    'action_url' => '/shipments',
                    'is_read' => false,
                ]);
            }

            return $shipment->fresh(['purchaseOrder.restaurant', 'purchaseOrder.supplier', 'items.purchaseOrderItem']);
        });
    }

    /**
     * Update PO status based on total shipped quantities across all shipments.
     */
    protected function updatePurchaseOrderStatusAfterShipment(PurchaseOrder $po): void
    {
        $allFullyShipped = true;

        foreach ($po->items as $poi) {
            $approvedQty = $poi->confirmed_quantity !== null
                ? (float)$poi->confirmed_quantity
                : (float)$poi->ordered_quantity;

            // Consider active shipments (PREPARING, IN_TRANSIT, ARRIVED)
            $totalShipped = (float)ShipmentItem::where('purchase_order_item_id', $poi->id)
                ->whereHas('shipment', fn($s) => $s->whereIn('status', ['PREPARING', 'IN_TRANSIT', 'ARRIVED']))
                ->sum('shipped_quantity');

            if ($totalShipped < ($approvedQty - 0.0001)) {
                $allFullyShipped = false;
                break;
            }
        }

        // When everything is shipped, status is SHIPPED; otherwise PROCESSING
        $newPoStatus = $allFullyShipped ? 'SHIPPED' : 'PROCESSING';
        if ($po->status !== $newPoStatus) {
            $po->status = $newPoStatus;
            $po->save();
        }
    }

    /**
     * Get confirmed POs ready for shipment with item remaining quantity calculations.
     */
    public function getConfirmedOrdersForShipment(User $user): array
    {
        $query = PurchaseOrder::with(['restaurant', 'supplier', 'items.supplierProduct.product']);

        $orders = $query->whereIn('status', ['CONFIRMED', 'PROCESSING'])
            ->orderBy('id', 'desc')
            ->get();

        $result = [];

        foreach ($orders as $order) {
            $orderItems = [];
            $hasRemaining = false;

            foreach ($order->items as $poi) {
                $approvedQty = $poi->confirmed_quantity !== null
                    ? (float)$poi->confirmed_quantity
                    : (float)$poi->ordered_quantity;

                $totalShipped = (float)ShipmentItem::where('purchase_order_item_id', $poi->id)
                    ->whereHas('shipment', fn($s) => $s->whereIn('status', ['PREPARING', 'IN_TRANSIT', 'ARRIVED']))
                    ->sum('shipped_quantity');

                $remainingQty = max(0, round($approvedQty - $totalShipped, 2));

                if ($remainingQty > 0) {
                    $hasRemaining = true;
                }

                $orderItems[] = [
                    'id' => $poi->id,
                    'supplier_product_id' => $poi->supplier_product_id,
                    'item_name_snapshot' => $poi->item_name_snapshot,
                    'unit' => $poi->unit,
                    'ordered_quantity' => (float)$poi->ordered_quantity,
                    'confirmed_quantity' => $approvedQty,
                    'already_shipped_quantity' => $totalShipped,
                    'remaining_quantity' => $remainingQty,
                    'unit_price' => (float)$poi->unit_price_at_order,
                ];
            }

            if ($hasRemaining) {
                $result[] = [
                    'id' => $order->id,
                    'po_number' => $order->po_number,
                    'restaurant_id' => $order->restaurant_id,
                    'restaurant_name' => $order->restaurant?->name,
                    'order_date' => $order->order_date?->format('Y-m-d'),
                    'expected_delivery_date' => $order->expected_delivery_date?->format('Y-m-d'),
                    'status' => $order->status,
                    'notes' => $order->notes,
                    'items' => $orderItems,
                ];
            }
        }

        return $result;
    }
}

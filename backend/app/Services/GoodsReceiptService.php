<?php

namespace App\Services;

use App\Models\ActivityLog;
use App\Models\GoodsReceipt;
use App\Models\GoodsReceiptItem;
use App\Models\Notification;
use App\Models\PurchaseOrder;
use App\Models\Shipment;
use App\Models\ShipmentItem;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class GoodsReceiptService
{
    /**
     * Record goods receipt from an arrived shipment.
     */
    public function createGoodsReceipt(array $data, User $user): GoodsReceipt
    {
        return DB::transaction(function () use ($data, $user) {
            /** @var Shipment $shipment */
            $shipment = Shipment::with([
                'purchaseOrder.restaurant',
                'purchaseOrder.supplier',
                'purchaseOrder.items',
                'items.purchaseOrderItem',
            ])
                ->lockForUpdate()
                ->findOrFail($data['shipment_id']);

            $po = $shipment->purchaseOrder;

            // 1. Ownership & Role check
            if ($user->isRestaurant() && $po->restaurant_id !== $user->restaurant?->id) {
                throw ValidationException::withMessages([
                    'authorization' => ['Anda tidak memiliki hak untuk mencatat penerimaan pengiriman milik restoran lain.']
                ]);
            }

            // 2. Shipment status check: must be IN_TRANSIT or ARRIVED
            if (!in_array($shipment->status, ['IN_TRANSIT', 'ARRIVED'], true)) {
                throw ValidationException::withMessages([
                    'shipment_id' => [
                        "Penerimaan barang hanya dapat dicatat untuk pengiriman yang sedang dalam perjalanan atau sudah tiba di lokasi (IN_TRANSIT / ARRIVED). Status saat ini: {$shipment->status}."
                    ]
                ]);
            }

            // 3. Duplicate receipt prevention
            $existingGr = GoodsReceipt::where('shipment_id', $shipment->id)->exists();
            if ($existingGr) {
                throw ValidationException::withMessages([
                    'shipment_id' => ['Pengiriman ini sudah memiliki catatan penerimaan barang sebelumnya.']
                ]);
            }

            // 4. Validate items against shipment items
            $requestedItems = collect($data['items']);
            $validatedItems = [];
            $hasIssues = false;
            $totalPayableAmount = 0.0;

            foreach ($shipment->items as $shpItem) {
                $poi = $shpItem->purchaseOrderItem;
                if (!$poi) {
                    continue;
                }

                $input = $requestedItems->firstWhere('purchase_order_item_id', $poi->id);
                if (!$input) {
                    throw ValidationException::withMessages([
                        'items' => ["Data penerimaan untuk item '{$poi->item_name_snapshot}' belum diisi."]
                    ]);
                }

                $shippedQty = (float)$shpItem->shipped_quantity;
                $goodQty = (float)($input['received_good_qty'] ?? 0);
                $damagedQty = (float)($input['received_damaged_qty'] ?? 0);
                $missingQty = (float)($input['received_missing_qty'] ?? 0);

                if ($goodQty < 0 || $damagedQty < 0 || $missingQty < 0) {
                    throw ValidationException::withMessages([
                        'items' => ["Kuantitas barang pada item '{$poi->item_name_snapshot}' tidak boleh bernilai negatif."]
                    ]);
                }

                // Balance equation: good + damaged + missing must equal shipped_qty
                $sumReported = round($goodQty + $damagedQty + $missingQty, 2);
                $shippedRounded = round($shippedQty, 2);

                if (abs($sumReported - $shippedRounded) > 0.001) {
                    throw ValidationException::withMessages([
                        'items' => [
                            "Total kuantitas (Baik: {$goodQty} + Rusak: {$damagedQty} + Kurang: {$missingQty} = {$sumReported}) harus sama dengan kuantitas yang dikirim ({$shippedQty} {$poi->unit}) untuk item '{$poi->item_name_snapshot}'."
                        ]
                    ]);
                }

                if ($damagedQty > 0 || $missingQty > 0) {
                    $hasIssues = true;
                }

                $unitPrice = (float)$poi->unit_price_at_order;
                $itemPayable = round($goodQty * $unitPrice, 2);
                $totalPayableAmount += $itemPayable;

                $validatedItems[] = [
                    'purchase_order_item_id' => $poi->id,
                    'ordered_qty' => (float)$poi->ordered_quantity,
                    'shipped_qty' => $shippedQty,
                    'received_good_qty' => $goodQty,
                    'received_damaged_qty' => $damagedQty,
                    'received_missing_qty' => $missingQty,
                    'damage_reason' => $damagedQty > 0 ? ($input['damage_reason'] ?? 'Barang cacat/rusak fisik saat diterima') : null,
                    'evidence_photo_url' => $input['evidence_photo_url'] ?? null,
                ];
            }

            if (empty($validatedItems)) {
                throw ValidationException::withMessages([
                    'items' => ['Pengiriman tidak memiliki item komoditas yang valid untuk diterima.']
                ]);
            }

            // 5. Generate sequential GR number (GR/YYYYMMDD/XXXX)
            $datePrefix = 'GR/' . date('Ymd') . '/';
            $lastGr = GoodsReceipt::where('gr_number', 'LIKE', "{$datePrefix}%")
                ->orderBy('id', 'desc')
                ->lockForUpdate()
                ->first();

            $nextSeq = 1;
            if ($lastGr && preg_match('/\/(\d+)$/', $lastGr->gr_number, $matches)) {
                $nextSeq = ((int)$matches[1]) + 1;
            }
            $grNumber = sprintf('%s%04d', $datePrefix, $nextSeq);

            $overallCondition = $hasIssues ? 'ISSUES_FOUND' : 'GOOD';

            // 6. Create GoodsReceipt Header
            $gr = GoodsReceipt::create([
                'gr_number' => $grNumber,
                'purchase_order_id' => $po->id,
                'shipment_id' => $shipment->id,
                'received_date' => $data['received_date'],
                'received_by_user_id' => $user->id,
                'overall_condition' => $overallCondition,
                'final_payable_amount' => round($totalPayableAmount, 2),
                'general_notes' => $data['general_notes'] ?? null,
            ]);

            // 7. Create GoodsReceipt Items
            foreach ($validatedItems as $vItem) {
                GoodsReceiptItem::create(array_merge($vItem, [
                    'goods_receipt_id' => $gr->id,
                ]));
            }

            // Update shipment status to ARRIVED if it was IN_TRANSIT
            if ($shipment->status === 'IN_TRANSIT') {
                $shipment->status = 'ARRIVED';
                $shipment->save();
            }

            // 8. Reconcile PO status (transitions to RECEIVED only when all shipments are arrived & received)
            $this->reconcilePurchaseOrderStatusAfterReceipt($po);

            // 9. Audit log
            ActivityLog::create([
                'user_id' => $user->id,
                'action' => 'CREATE_GOODS_RECEIPT',
                'subject_type' => GoodsReceipt::class,
                'subject_id' => $gr->id,
                'old_values' => null,
                'new_values' => [
                    'gr_number' => $grNumber,
                    'po_number' => $po->po_number,
                    'shipment_number' => $shipment->shipment_number,
                    'overall_condition' => $overallCondition,
                    'final_payable_amount' => round($totalPayableAmount, 2),
                    'items_count' => count($validatedItems),
                ],
                'ip_address' => request()->ip(),
                'user_agent' => request()->userAgent(),
            ]);

            // 10. Notify Admin/Supplier
            $recipientId = $po->supplier?->user_id ?? User::whereHas('role', fn($q) => $q->where('name', 'ADMIN'))->value('id');
            if ($recipientId) {
                $condText = $overallCondition === 'GOOD' ? 'seluruhnya dalam kondisi BAIK' : 'ditemukan catatan barang RUSAK / KURANG';
                Notification::create([
                    'user_id' => $recipientId,
                    'title' => 'Barang Telah Diterima Restoran',
                    'message' => "Restoran {$po->restaurant?->name} telah mencatat penerimaan untuk pengiriman {$shipment->shipment_number} ({$grNumber}). Kondisi: {$condText}.",
                    'type' => $overallCondition === 'GOOD' ? 'SUCCESS' : 'WARNING',
                    'action_url' => '/goods-receipts',
                    'is_read' => false,
                ]);
            }

            return $gr->fresh([
                'purchaseOrder.restaurant',
                'purchaseOrder.supplier',
                'shipment',
                'receivedByUser',
                'items.purchaseOrderItem',
            ]);
        });
    }

    /**
     * Reconcile Purchase Order status.
     * Transitions PO to RECEIVED only when all approved items are fully shipped,
     * all shipments have ARRIVED, and all shipments have been acknowledged via GoodsReceipt.
     */
    public function reconcilePurchaseOrderStatusAfterReceipt(PurchaseOrder $po): void
    {
        $po->loadMissing(['items', 'shipments']);

        // Check if all approved items have been shipped
        $allFullyShipped = true;
        foreach ($po->items as $poi) {
            $approvedQty = $poi->confirmed_quantity !== null
                ? (float)$poi->confirmed_quantity
                : (float)$poi->ordered_quantity;

            $totalShipped = (float)ShipmentItem::where('purchase_order_item_id', $poi->id)
                ->whereHas('shipment', fn($s) => $s->whereIn('status', ['PREPARING', 'IN_TRANSIT', 'ARRIVED']))
                ->sum('shipped_quantity');

            if ($totalShipped < ($approvedQty - 0.0001)) {
                $allFullyShipped = false;
                break;
            }
        }

        // Check all shipments for this PO
        $allShipments = Shipment::where('purchase_order_id', $po->id)->get();
        if ($allShipments->isEmpty()) {
            return;
        }

        $allShipmentsArrivedAndReceived = true;
        foreach ($allShipments as $s) {
            if ($s->status !== 'ARRIVED') {
                $allShipmentsArrivedAndReceived = false;
                break;
            }

            $hasGr = GoodsReceipt::where('shipment_id', $s->id)->exists();
            if (!$hasGr) {
                $allShipmentsArrivedAndReceived = false;
                break;
            }
        }

        if ($allFullyShipped && $allShipmentsArrivedAndReceived) {
            $po->status = 'RECEIVED';
            $po->save();
        }
    }

    /**
     * Get arrived shipments that are pending goods receipt.
     */
    public function getPendingShipmentsForReceipt(User $user): array
    {
        $query = Shipment::with([
            'purchaseOrder.restaurant',
            'purchaseOrder.supplier',
            'items.purchaseOrderItem',
        ])
            ->whereIn('status', ['IN_TRANSIT', 'ARRIVED'])
            ->whereDoesntHave('goodsReceipt');

        if ($user->isRestaurant()) {
            $query->whereHas('purchaseOrder', fn($q) => $q->where('restaurant_id', $user->restaurant?->id));
        }

        $shipments = $query->orderBy('id', 'desc')->get();

        return $shipments->map(function ($s) {
            $po = $s->purchaseOrder;
            return [
                'id' => $s->id,
                'shipment_number' => $s->shipment_number,
                'shipping_date' => $s->shipping_date?->toISOString(),
                'courier_name' => $s->courier_name,
                'vehicle_number' => $s->vehicle_number,
                'driver_name' => $s->driver_name,
                'tracking_number' => $s->tracking_number,
                'status' => $s->status,
                'purchase_order_id' => $po?->id,
                'po_number' => $po?->po_number,
                'restaurant_name' => $po?->restaurant?->name,
                'supplier_name' => $po?->supplier?->name,
                'items' => $s->items->map(function ($si) {
                    $poi = $si->purchaseOrderItem;
                    return [
                        'id' => $si->id,
                        'purchase_order_item_id' => $si->purchase_order_item_id,
                        'item_name' => $poi?->item_name_snapshot ?? 'Item',
                        'unit' => $poi?->unit ?? 'kg',
                        'unit_price' => (float)($poi?->unit_price_at_order ?? 0),
                        'ordered_qty' => (float)($poi?->ordered_quantity ?? 0),
                        'shipped_qty' => (float)$si->shipped_quantity,
                    ];
                }),
            ];
        })->toArray();
    }
}

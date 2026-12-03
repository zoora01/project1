<?php

namespace App\Services;

use App\Models\ActivityLog;
use App\Models\InventoryLog;
use App\Models\Notification;
use App\Models\OrderConfirmation;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use App\Models\Restaurant;
use App\Models\Shipment;
use App\Models\ShipmentItem;
use App\Models\SupplierProduct;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PurchaseOrderService
{
    /**
     * Create a purchase order with items in an atomic database transaction.
     */
    public function createOrder(array $data, User $user): PurchaseOrder
    {
        $restaurant = $user->restaurant;
        if (!$restaurant && $user->isAdmin() && isset($data['restaurant_id'])) {
            $restaurant = Restaurant::findOrFail($data['restaurant_id']);
        }

        if (!$restaurant) {
            throw ValidationException::withMessages([
                'restaurant' => ['Profil usaha restoran tidak ditemukan untuk akun ini.']
            ]);
        }

        $itemsData = $data['items'] ?? [];
        if (empty($itemsData)) {
            throw ValidationException::withMessages([
                'items' => ['Keranjang belanja harus memuat minimal 1 produk komoditas.']
            ]);
        }

        $status = strtoupper($data['status'] ?? 'SUBMITTED');
        if (!in_array($status, ['DRAFT', 'SUBMITTED'], true)) {
            $status = 'SUBMITTED';
        }

        return DB::transaction(function () use ($restaurant, $itemsData, $data, $status, $user) {
            // 1. Collect all supplier_product_ids and lock rows
            $spIds = array_column($itemsData, 'supplier_product_id');
            
            /** @var \Illuminate\Database\Eloquent\Collection<int, SupplierProduct> $supplierProducts */
            $supplierProducts = SupplierProduct::with(['product', 'supplier'])
                ->whereIn('id', $spIds)
                ->lockForUpdate()
                ->get()
                ->keyBy('id');

            if ($supplierProducts->count() !== count(array_unique($spIds))) {
                throw ValidationException::withMessages([
                    'items' => ['Satu atau lebih produk yang dipilih tidak ditemukan dalam katalog pasokan.']
                ]);
            }

            // 2. Validate Single Supplier Rule
            $supplierIds = $supplierProducts->pluck('supplier_id')->unique();
            if ($supplierIds->count() > 1) {
                throw ValidationException::withMessages([
                    'supplier_id' => [
                        'Satu Purchase Order hanya boleh berisi produk dari satu supplier yang sama. Silakan buat PO terpisah untuk supplier yang berbeda.'
                    ]
                ]);
            }

            $supplierId = $supplierIds->first();
            $supplier = $supplierProducts->first()->supplier;

            if (!$supplier || !$supplier->is_active) {
                throw ValidationException::withMessages([
                    'supplier_id' => ['Mitra supplier sedang tidak aktif dalam sistem pengadaan.']
                ]);
            }

            // 3. Validate Stock & Active Status and Compute Totals
            $subtotal = 0;
            $validatedItems = [];

            foreach ($itemsData as $item) {
                $spId = $item['supplier_product_id'];
                /** @var SupplierProduct $sp */
                $sp = $supplierProducts->get($spId);
                $qty = (float)$item['ordered_quantity'];

                if ($qty <= 0) {
                    throw ValidationException::withMessages([
                        "items.{$spId}" => ["Kuantitas pesanan untuk '{$sp->product->name}' harus lebih dari 0."]
                    ]);
                }

                if (!$sp->is_active) {
                    throw ValidationException::withMessages([
                        "items.{$spId}" => ["Komoditas '{$sp->product->name}' sedang tidak aktif atau tidak tersedia untuk dipesan."]
                    ]);
                }

                // Price is strictly taken from the DB snapshot (client-provided price is ignored)
                $unitPrice = (float)$sp->unit_price;
                $itemSubtotal = $unitPrice * $qty;
                $subtotal += $itemSubtotal;

                $validatedItems[] = [
                    'sp' => $sp,
                    'sku' => $sp->sku,
                    'ordered_quantity' => $qty,
                    'unit_price' => $unitPrice,
                    'subtotal_price' => $itemSubtotal,
                    'unit' => $sp->unit,
                    'item_notes' => $item['item_notes'] ?? null,
                ];
            }

            // 4. Generate sequential PO Number (format: PO-YYYYMMDD-XXXX, e.g. PO-20261123-0001)
            $datePrefix = 'PO-' . date('Ymd') . '-';
            $lastPo = PurchaseOrder::where('po_number', 'LIKE', "{$datePrefix}%")
                ->orderBy('id', 'desc')
                ->lockForUpdate()
                ->first();

            $nextSequence = 1;
            if ($lastPo && preg_match('/-(\d+)$/', $lastPo->po_number, $matches)) {
                $nextSequence = ((int)$matches[1]) + 1;
            }
            $poNumber = sprintf('%s%04d', $datePrefix, $nextSequence);

            $deliveryAddress = !empty($data['delivery_address'])
                ? trim($data['delivery_address'])
                : ($restaurant->address . ($restaurant->city ? ', ' . $restaurant->city : ''));

            // 5. Create Purchase Order Header
            $po = PurchaseOrder::create([
                'po_number' => $poNumber,
                'restaurant_id' => $restaurant->id,
                'supplier_id' => $supplierId,
                'order_date' => now()->toDateString(),
                'expected_delivery_date' => $data['expected_delivery_date'],
                'delivery_address' => $deliveryAddress,
                'status' => $status,
                'subtotal_amount' => $subtotal,
                'tax_amount' => 0,
                'shipping_cost' => 0,
                'total_amount' => $subtotal,
                'notes' => $data['notes'] ?? null,
            ]);

            // 6. Create Items with complete snapshot (price, name, SKU)
            // Note for Tahap 5A: Stock is NOT deducted/reserved at this stage (handled during Admin confirmation)
            foreach ($validatedItems as $vItem) {
                /** @var SupplierProduct $sp */
                $sp = $vItem['sp'];
                $qty = $vItem['ordered_quantity'];

                PurchaseOrderItem::create([
                    'purchase_order_id' => $po->id,
                    'supplier_product_id' => $sp->id,
                    'item_sku_snapshot' => $vItem['sku'],
                    'item_name_snapshot' => $sp->product->name,
                    'unit_price_at_order' => $vItem['unit_price'],
                    'unit' => $vItem['unit'],
                    'ordered_quantity' => $qty,
                    'confirmed_quantity' => null,
                    'subtotal_price' => $vItem['subtotal_price'],
                    'item_notes' => $vItem['item_notes'],
                ]);
            }

            // 7. Audit log
            ActivityLog::create([
                'user_id' => $user->id,
                'action' => 'CREATE_PURCHASE_ORDER',
                'subject_type' => PurchaseOrder::class,
                'subject_id' => $po->id,
                'old_values' => null,
                'new_values' => [
                    'po_number' => $po->po_number,
                    'status' => $po->status,
                    'total_amount' => $po->total_amount,
                    'items_count' => count($validatedItems),
                ],
                'ip_address' => request()->ip(),
                'user_agent' => request()->userAgent(),
            ]);

            // 7b. Optional Auto-Confirm if enabled for this restaurant & status is SUBMITTED
            $autoConfirmed = false;
            if ($po->status === 'SUBMITTED' && $restaurant->auto_confirm_po) {
                $allSufficient = true;
                foreach ($validatedItems as $vItem) {
                    /** @var SupplierProduct $sp */
                    $sp = $vItem['sp'];
                    if ((float)$sp->available_stock < $vItem['ordered_quantity']) {
                        $allSufficient = false;
                        break;
                    }
                }

                if ($allSufficient) {
                    foreach ($po->items()->get() as $poItem) {
                        /** @var SupplierProduct $sp */
                        $sp = $supplierProducts->get($poItem->supplier_product_id);
                        $qty = (float)$poItem->ordered_quantity;

                        $oldPhysical = (float)$sp->physical_stock;
                        $newPhysical = $oldPhysical - $qty;
                        $sp->physical_stock = $newPhysical;
                        $sp->save();

                        InventoryLog::create([
                            'supplier_product_id' => $sp->id,
                            'transaction_type' => 'ORDER_CONFIRMATION',
                            'quantity_change' => -$qty,
                            'physical_stock_before' => $oldPhysical,
                            'physical_stock_after' => $newPhysical,
                            'reserved_stock_before' => $sp->reserved_stock,
                            'reserved_stock_after' => $sp->reserved_stock,
                            'reference_number' => $po->po_number,
                            'notes' => "Konfirmasi otomatis sistem untuk pesanan {$po->po_number} ({$restaurant->name})",
                            'created_by' => $user->id,
                        ]);

                        $poItem->confirmed_quantity = $qty;
                        $poItem->save();
                    }

                    $po->status = 'CONFIRMED';
                    $po->save();

                    OrderConfirmation::create([
                        'purchase_order_id' => $po->id,
                        'confirmed_by_user_id' => null,
                        'is_auto_confirmed' => true,
                        'confirmation_type' => 'FULL_APPROVAL',
                        'confirmation_date' => now(),
                        'notes' => 'Dikonfirmasi otomatis oleh sistem (seluruh stok mencukupi).',
                    ]);

                    ActivityLog::create([
                        'user_id' => $user->id,
                        'action' => 'AUTO_CONFIRM_PURCHASE_ORDER',
                        'subject_type' => PurchaseOrder::class,
                        'subject_id' => $po->id,
                        'old_values' => ['status' => 'SUBMITTED'],
                        'new_values' => ['status' => 'CONFIRMED', 'is_auto_confirmed' => true],
                        'ip_address' => request()->ip(),
                        'user_agent' => request()->userAgent(),
                    ]);

                    $autoConfirmed = true;
                }
            }

            // 8. Notify supplier/admin & restaurant
            if ($autoConfirmed) {
                if ($restaurant->user_id) {
                    Notification::create([
                        'user_id' => $restaurant->user_id,
                        'title' => 'Pesanan Dikonfirmasi Otomatis',
                        'message' => "Purchase Order {$po->po_number} telah dikonfirmasi otomatis oleh sistem dan siap diproses.",
                        'type' => 'SUCCESS',
                        'action_url' => '/purchase-orders',
                        'is_read' => false,
                    ]);
                }
            } elseif ($po->status === 'SUBMITTED') {
                $recipientId = $po->supplier?->user_id ?? User::whereHas('role', fn($q) => $q->where('name', 'ADMIN'))->value('id');
                if ($recipientId) {
                    Notification::create([
                        'user_id' => $recipientId,
                        'title' => 'Pesanan Baru Diterima',
                        'message' => "Restoran {$restaurant->name} telah mengirimkan Purchase Order {$po->po_number} (Rp " . number_format($po->total_amount, 0, ',', '.') . ").",
                        'type' => 'INFO',
                        'action_url' => '/purchase-orders',
                        'is_read' => false,
                    ]);
                }
            }

            return $po->fresh(['restaurant', 'supplier', 'items.supplierProduct.product', 'confirmation']);
        });
    }

    /**
     * Submit a DRAFT purchase order to the supplier.
     */
    public function submitDraft(int $poId, User $user): PurchaseOrder
    {
        return DB::transaction(function () use ($poId, $user) {
            /** @var PurchaseOrder $po */
            $po = PurchaseOrder::with(['items.supplierProduct.product', 'restaurant', 'supplier'])
                ->lockForUpdate()
                ->findOrFail($poId);

            // Ownership check
            if ($user->isRestaurant() && $po->restaurant_id !== $user->restaurant?->id) {
                throw ValidationException::withMessages([
                    'authorization' => ['Anda tidak memiliki hak untuk mengirim PO milik restoran lain.']
                ]);
            }

            if ($po->status !== 'DRAFT') {
                throw ValidationException::withMessages([
                    'status' => ["Purchase Order tidak dapat dikirim karena berstatus {$po->status} (hanya DRAFT yang dapat dikirim)."]
                ]);
            }

            // Check stock and reserve
            foreach ($po->items as $item) {
                $sp = SupplierProduct::where('id', $item->supplier_product_id)
                    ->lockForUpdate()
                    ->firstOrFail();

                if (!$sp->is_active) {
                    throw ValidationException::withMessages([
                        'items' => ["Komoditas '{$sp->product->name}' sedang tidak aktif dipasok oleh supplier."]
                    ]);
                }

                $available = (float)$sp->available_stock;
                $qty = (float)$item->ordered_quantity;

                if ($available < $qty) {
                    throw ValidationException::withMessages([
                        'items' => [
                            "Stok tersedia untuk '{$sp->product->name}' tidak mencukupi untuk dikirim. Tersedia: {$available} {$sp->unit}, diminta: {$qty} {$sp->unit}."
                        ]
                    ]);
                }

                $oldReserved = (float)$sp->reserved_stock;
                $sp->reserved_stock = $oldReserved + $qty;
                $sp->save();

                InventoryLog::create([
                    'supplier_product_id' => $sp->id,
                    'transaction_type' => 'RESERVED',
                    'quantity_change' => $qty,
                    'physical_stock_before' => $sp->physical_stock,
                    'physical_stock_after' => $sp->physical_stock,
                    'reserved_stock_before' => $oldReserved,
                    'reserved_stock_after' => $sp->reserved_stock,
                    'reference_number' => $po->po_number,
                    'notes' => "Alokasi pesanan {$po->po_number} (pengiriman draf)",
                    'created_by' => $user->id,
                ]);
            }

            $po->status = 'SUBMITTED';
            $po->save();

            ActivityLog::create([
                'user_id' => $user->id,
                'action' => 'SUBMIT_PURCHASE_ORDER',
                'subject_type' => PurchaseOrder::class,
                'subject_id' => $po->id,
                'old_values' => ['status' => 'DRAFT'],
                'new_values' => ['status' => 'SUBMITTED'],
                'ip_address' => request()->ip(),
                'user_agent' => request()->userAgent(),
            ]);

            // Notify Admin/supplier
            $recipientId = $po->supplier?->user_id ?? User::whereHas('role', fn($q) => $q->where('name', 'ADMIN'))->value('id');
            if ($recipientId) {
                Notification::create([
                    'user_id' => $recipientId,
                    'title' => 'Pesanan Baru Diterima',
                    'message' => "Restoran {$po->restaurant?->name} telah mengirimkan Purchase Order {$po->po_number} (Rp " . number_format($po->total_amount, 0, ',', '.') . ").",
                    'type' => 'INFO',
                    'action_url' => '/purchase-orders',
                    'is_read' => false,
                ]);
            }

            return $po->fresh(['restaurant', 'supplier', 'items.supplierProduct.product']);
        });
    }

    /**
     * Cancel a purchase order (DRAFT or SUBMITTED).
     */
    public function cancelOrder(int $poId, User $user, ?string $reason = null): PurchaseOrder
    {
        return DB::transaction(function () use ($poId, $user, $reason) {
            /** @var PurchaseOrder $po */
            $po = PurchaseOrder::with(['items.supplierProduct', 'restaurant', 'supplier'])
                ->lockForUpdate()
                ->findOrFail($poId);

            // Ownership & Role-based cancellation validation
            if ($user->isRestaurant()) {
                if ($po->restaurant_id !== $user->restaurant?->id) {
                    throw ValidationException::withMessages([
                        'authorization' => ['Anda tidak memiliki hak untuk membatalkan PO milik restoran lain.']
                    ]);
                }
                // Restaurant can only cancel DRAFT or SUBMITTED
                if (!in_array($po->status, ['DRAFT', 'SUBMITTED'], true)) {
                    throw ValidationException::withMessages([
                        'status' => ["Restoran tidak dapat membatalkan pesanan yang berstatus {$po->status}."]
                    ]);
                }
            } elseif ($user->isAdmin()) {
                if ($po->status === 'SHIPPED') {
                    throw ValidationException::withMessages([
                        'status' => ['Pesanan yang sudah dikirim (SHIPPED) tidak dapat dibatalkan.']
                    ]);
                }
                if (in_array($po->status, ['CANCELLED', 'REJECTED', 'COMPLETED'], true)) {
                    throw ValidationException::withMessages([
                        'status' => ["Pesanan berstatus {$po->status} tidak dapat dibatalkan."]
                    ]);
                }
                // Admin cancelling CONFIRMED requires mandatory reason
                if ($po->status === 'CONFIRMED' && empty(trim($reason ?? ''))) {
                    throw ValidationException::withMessages([
                        'reason' => ['Alasan pembatalan pesanan terkonfirmasi wajib diisi.']
                    ]);
                }
            } else {
                throw ValidationException::withMessages([
                    'authorization' => ['Anda tidak memiliki hak untuk membatalkan pesanan.']
                ]);
            }

            $oldStatus = $po->status;

            // If it was CONFIRMED, return deducted physical stock in one transaction
            if ($oldStatus === 'CONFIRMED') {
                foreach ($po->items as $item) {
                    $approvedQty = (float)($item->confirmed_quantity ?? $item->ordered_quantity);
                    if ($approvedQty > 0) {
                        $sp = SupplierProduct::where('id', $item->supplier_product_id)
                            ->lockForUpdate()
                            ->first();

                        if ($sp) {
                            $oldPhysical = (float)$sp->physical_stock;
                            $newPhysical = $oldPhysical + $approvedQty;
                            $sp->physical_stock = $newPhysical;
                            $sp->save();

                            InventoryLog::create([
                                'supplier_product_id' => $sp->id,
                                'transaction_type' => 'RESTOCK',
                                'quantity_change' => $approvedQty,
                                'physical_stock_before' => $oldPhysical,
                                'physical_stock_after' => $newPhysical,
                                'reserved_stock_before' => $sp->reserved_stock,
                                'reserved_stock_after' => $sp->reserved_stock,
                                'reference_number' => $po->po_number,
                                'notes' => "Pengembalian stok pembatalan pesanan terkonfirmasi {$po->po_number}: " . ($reason ?: 'Dibatalkan oleh Admin'),
                                'created_by' => $user->id,
                            ]);
                        }
                    }
                }
            } elseif ($oldStatus === 'SUBMITTED') {
                // If there was any reserved stock, release it
                foreach ($po->items as $item) {
                    $sp = SupplierProduct::where('id', $item->supplier_product_id)
                        ->lockForUpdate()
                        ->first();

                    if ($sp && (float)$sp->reserved_stock > 0) {
                        $qty = (float)$item->ordered_quantity;
                        $oldReserved = (float)$sp->reserved_stock;
                        $releaseQty = min($qty, $oldReserved);

                        if ($releaseQty > 0) {
                            $newReserved = $oldReserved - $releaseQty;
                            $sp->reserved_stock = $newReserved;
                            $sp->save();

                            InventoryLog::create([
                                'supplier_product_id' => $sp->id,
                                'transaction_type' => 'RELEASE_RESERVED',
                                'quantity_change' => -$releaseQty,
                                'physical_stock_before' => $sp->physical_stock,
                                'physical_stock_after' => $sp->physical_stock,
                                'reserved_stock_before' => $oldReserved,
                                'reserved_stock_after' => $newReserved,
                                'reference_number' => $po->po_number,
                                'notes' => "Pelepasan stok terpesan karena pembatalan PO {$po->po_number}" . ($reason ? ": {$reason}" : ''),
                                'created_by' => $user->id,
                            ]);
                        }
                    }
                }
            }

            $po->status = 'CANCELLED';
            if ($reason) {
                $prefix = $user->isAdmin() ? '[Dibatalkan Admin]' : '[Dibatalkan Restoran]';
                $po->notes = trim(($po->notes ?? '') . "\n{$prefix}: " . $reason);
            }
            $po->save();

            ActivityLog::create([
                'user_id' => $user->id,
                'action' => 'CANCEL_PURCHASE_ORDER',
                'subject_type' => PurchaseOrder::class,
                'subject_id' => $po->id,
                'old_values' => ['status' => $oldStatus],
                'new_values' => ['status' => 'CANCELLED', 'reason' => $reason],
                'ip_address' => request()->ip(),
                'user_agent' => request()->userAgent(),
            ]);

            // Notify Admin or Restaurant
            if ($oldStatus === 'SUBMITTED' || $oldStatus === 'CONFIRMED') {
                $recipientId = $user->isAdmin()
                    ? $po->restaurant?->user_id
                    : ($po->supplier?->user_id ?? User::whereHas('role', fn($q) => $q->where('name', 'ADMIN'))->value('id'));

                if ($recipientId) {
                    Notification::create([
                        'user_id' => $recipientId,
                        'title' => 'Pesanan Dibatalkan',
                        'message' => "Purchase Order {$po->po_number} telah dibatalkan." . ($reason ? " Alasan: {$reason}" : ''),
                        'type' => 'WARNING',
                        'action_url' => '/purchase-orders',
                        'is_read' => false,
                    ]);
                }
            }

            return $po->fresh(['restaurant', 'supplier', 'items.supplierProduct.product']);
        });
    }

    /**
     * Ship a confirmed purchase order and generate Surat Jalan (SJ-YYYYMMDD-XXXX).
     */
    public function shipOrder(int $poId, User $user, array $data): Shipment
    {
        return DB::transaction(function () use ($poId, $user, $data) {
            /** @var PurchaseOrder $po */
            $po = PurchaseOrder::with(['items.supplierProduct', 'restaurant', 'supplier', 'shipments'])
                ->lockForUpdate()
                ->findOrFail($poId);

            // 1. Role check: Only ADMIN can ship orders
            if (!$user->isAdmin()) {
                throw ValidationException::withMessages([
                    'authorization' => ['Hanya Admin yang memiliki hak untuk mengirim pesanan dan membuat surat jalan.']
                ]);
            }

            // 2. Status check: Only CONFIRMED orders can be shipped
            if ($po->status !== 'CONFIRMED') {
                throw ValidationException::withMessages([
                    'status' => ["Hanya pesanan berstatus CONFIRMED yang dapat dikirim. Status saat ini: {$po->status}."]
                ]);
            }

            // 3. Prevent duplicate shipment
            if ($po->shipments()->exists() || $po->status === 'SHIPPED') {
                throw ValidationException::withMessages([
                    'status' => ['Pesanan ini sudah memiliki surat jalan atau sudah dikirim sebelumnya.']
                ]);
            }

            // 4. Generate sequential Surat Jalan number (SJ-YYYYMMDD-XXXX)
            $datePrefix = 'SJ-' . date('Ymd') . '-';
            $lastSj = Shipment::where('shipment_number', 'LIKE', "{$datePrefix}%")
                ->orderBy('id', 'desc')
                ->lockForUpdate()
                ->first();

            $nextSeq = 1;
            if ($lastSj && preg_match('/-(\d+)$/', $lastSj->shipment_number, $matches)) {
                $nextSeq = ((int)$matches[1]) + 1;
            }
            $sjNumber = sprintf('%s%04d', $datePrefix, $nextSeq);

            // 5. Create Shipment header
            $shippingDate = !empty($data['shipping_date']) ? $data['shipping_date'] : now();
            $shipment = Shipment::create([
                'shipment_number' => $sjNumber,
                'purchase_order_id' => $po->id,
                'shipping_date' => $shippingDate,
                'courier_name' => !empty($data['courier_name']) ? $data['courier_name'] : 'Armada Sendiri',
                'vehicle_number' => $data['vehicle_number'] ?? null,
                'driver_name' => $data['driver_name'] ?? null,
                'tracking_number' => $data['tracking_number'] ?? null,
                'status' => 'IN_TRANSIT',
                'shipping_notes' => $data['notes'] ?? ($data['shipping_notes'] ?? null),
                'created_by' => $user->id,
            ]);

            // 6. Create Shipment Items (snapshot of confirmed quantity, stock NOT deducted)
            foreach ($po->items as $item) {
                $shippedQty = (float)($item->confirmed_quantity ?? $item->ordered_quantity);
                if ($shippedQty > 0) {
                    ShipmentItem::create([
                        'shipment_id' => $shipment->id,
                        'purchase_order_item_id' => $item->id,
                        'shipped_quantity' => $shippedQty,
                    ]);
                }
            }

            // 7. Update PO status to SHIPPED
            $oldStatus = $po->status;
            $po->status = 'SHIPPED';
            $po->save();

            // 8. Activity log
            ActivityLog::create([
                'user_id' => $user->id,
                'action' => 'SHIP_ORDER',
                'subject_type' => Shipment::class,
                'subject_id' => $shipment->id,
                'old_values' => ['po_status' => $oldStatus],
                'new_values' => [
                    'po_status' => 'SHIPPED',
                    'shipment_number' => $sjNumber,
                    'driver_name' => $data['driver_name'] ?? null,
                    'vehicle_number' => $data['vehicle_number'] ?? null,
                ],
                'ip_address' => request()->ip(),
                'user_agent' => request()->userAgent(),
            ]);

            // 9. Notify restaurant
            if ($po->restaurant?->user_id) {
                $courierInfo = !empty($data['driver_name']) ? " via {$data['driver_name']}" : '';
                Notification::create([
                    'user_id' => $po->restaurant->user_id,
                    'title' => 'Pesanan Telah Dikirim',
                    'message' => "Purchase Order {$po->po_number} telah dikirim dengan Surat Jalan {$sjNumber}{$courierInfo}.",
                    'type' => 'INFO',
                    'action_url' => '/purchase-orders',
                    'is_read' => false,
                ]);
            }

            return $shipment->fresh(['purchaseOrder.restaurant', 'purchaseOrder.supplier', 'items.purchaseOrderItem']);
        });
    }

    /**
     * Confirm incoming purchase order by supplier/admin.
     */
    public function confirmOrderBySupplier(int $poId, User $user, ?string $notes = null, ?array $itemsApproval = null): PurchaseOrder
    {
        return DB::transaction(function () use ($poId, $user, $notes, $itemsApproval) {
            /** @var PurchaseOrder $po */
            $po = PurchaseOrder::with(['items.supplierProduct', 'restaurant', 'supplier', 'confirmation'])
                ->lockForUpdate()
                ->findOrFail($poId);

            // 1. Authorization check
            if (!$user->isAdmin()) {
                throw ValidationException::withMessages([
                    'authorization' => ['Hanya Admin yang memiliki hak untuk mengonfirmasi pesanan pembelian.']
                ]);
            }

            // 2. State & duplicate confirmation check
            if ($po->status !== 'SUBMITTED') {
                throw ValidationException::withMessages([
                    'status' => ["Purchase Order berstatus {$po->status} tidak dapat dikonfirmasi. Hanya status SUBMITTED yang dapat diproses."]
                ]);
            }

            if ($po->confirmation) {
                throw ValidationException::withMessages([
                    'confirmation' => ['Purchase Order ini sudah pernah dikonfirmasi atau ditolak sebelumnya.']
                ]);
            }

            // 3. Map approved quantities
            $approvedMap = [];
            if (!empty($itemsApproval)) {
                foreach ($itemsApproval as $appr) {
                    if (isset($appr['id'])) {
                        $approvedMap[$appr['id']] = (float)$appr['confirmed_quantity'];
                    } elseif (isset($appr['supplier_product_id'])) {
                        $approvedMap['sp_' . $appr['supplier_product_id']] = (float)$appr['confirmed_quantity'];
                    }
                }
            }

            $newConfirmedTotal = 0;
            $oldRequestedTotal = (float)$po->total_amount;

            // 4. Validate and apply approved quantity, deduct stock, and log mutation
            foreach ($po->items as $item) {
                $confirmedQty = array_key_exists($item->id, $approvedMap)
                    ? $approvedMap[$item->id]
                    : ($approvedMap['sp_' . $item->supplier_product_id] ?? (float)$item->ordered_quantity);

                // Cannot be negative
                if ($confirmedQty < 0) {
                    throw ValidationException::withMessages([
                        "items.{$item->id}" => ["Kuantitas disetujui untuk '{$item->item_name_snapshot}' tidak boleh negatif."]
                    ]);
                }

                // Cannot exceed requested quantity
                $requestedQty = (float)$item->ordered_quantity;
                if ($confirmedQty > $requestedQty) {
                    throw ValidationException::withMessages([
                        "items.{$item->id}" => [
                            "Kuantitas disetujui ({$confirmedQty} {$item->unit}) tidak boleh melebihi kuantitas yang diminta ({$requestedQty} {$item->unit}) untuk komoditas '{$item->item_name_snapshot}'."
                        ]
                    ]);
                }

                // Lock supplier product to check and deduct stock
                $sp = SupplierProduct::where('id', $item->supplier_product_id)
                    ->lockForUpdate()
                    ->first();

                if ($sp) {
                    $availableStock = (float)$sp->available_stock;
                    if ($confirmedQty > $availableStock) {
                        throw ValidationException::withMessages([
                            "items.{$item->id}" => [
                                "Kuantitas disetujui ({$confirmedQty} {$item->unit}) melebihi stok yang tersedia saat ini ({$availableStock} {$sp->unit}) untuk komoditas '{$item->item_name_snapshot}'."
                            ]
                        ]);
                    }

                    // Deduct physical stock
                    if ($confirmedQty > 0) {
                        $oldPhysical = (float)$sp->physical_stock;
                        $newPhysical = $oldPhysical - $confirmedQty;
                        $sp->physical_stock = $newPhysical;
                        $sp->save();

                        // Log inventory mutation
                        InventoryLog::create([
                            'supplier_product_id' => $sp->id,
                            'transaction_type' => 'ORDER_CONFIRMATION',
                            'quantity_change' => -$confirmedQty,
                            'physical_stock_before' => $oldPhysical,
                            'physical_stock_after' => $newPhysical,
                            'reserved_stock_before' => $sp->reserved_stock,
                            'reserved_stock_after' => $sp->reserved_stock,
                            'reference_number' => $po->po_number,
                            'notes' => "Pengurangan stok konfirmasi pesanan {$po->po_number} (" . ($po->restaurant?->name ?? 'Restoran') . ")" . ($notes ? ": {$notes}" : ''),
                            'created_by' => $user->id,
                        ]);
                    }
                }

                // Update item with confirmed quantity and recalculate subtotal based on snapshot price
                $itemSubtotal = $confirmedQty * (float)$item->unit_price_at_order;
                $item->confirmed_quantity = $confirmedQty;
                $item->subtotal_price = $itemSubtotal;
                $item->save();

                $newConfirmedTotal += $itemSubtotal;
            }

            // 5. Update PO status and confirmed total amount
            $oldStatus = $po->status;
            $po->status = 'CONFIRMED';
            $po->subtotal_amount = $newConfirmedTotal;
            $po->total_amount = $newConfirmedTotal;
            $po->save();

            // 6. Record in order_confirmations
            $confirmationType = ($newConfirmedTotal < $oldRequestedTotal) ? 'PARTIAL_APPROVAL' : 'FULL_APPROVAL';
            OrderConfirmation::create([
                'purchase_order_id' => $po->id,
                'confirmed_by_user_id' => $user->id,
                'confirmation_type' => $confirmationType,
                'confirmation_date' => now(),
                'notes' => $notes,
            ]);

            // 7. Activity log
            ActivityLog::create([
                'user_id' => $user->id,
                'action' => 'CONFIRM_PURCHASE_ORDER',
                'subject_type' => PurchaseOrder::class,
                'subject_id' => $po->id,
                'old_values' => ['status' => $oldStatus, 'total_amount' => $oldRequestedTotal],
                'new_values' => [
                    'status' => 'CONFIRMED',
                    'total_amount' => $newConfirmedTotal,
                    'confirmation_type' => $confirmationType,
                    'notes' => $notes
                ],
                'ip_address' => request()->ip(),
                'user_agent' => request()->userAgent(),
            ]);

            // 8. Notify restaurant
            if ($po->restaurant?->user_id) {
                Notification::create([
                    'user_id' => $po->restaurant->user_id,
                    'title' => 'Pesanan Dikonfirmasi Supplier',
                    'message' => "Purchase Order {$po->po_number} telah dikonfirmasi oleh supplier dengan total Rp " . number_format($newConfirmedTotal, 0, ',', '.') . ".",
                    'type' => 'INFO',
                    'action_url' => '/purchase-orders',
                    'is_read' => false,
                ]);
            }

            return $po->fresh(['restaurant', 'supplier', 'items.supplierProduct.product', 'confirmation.confirmedByUser']);
        });
    }

    /**
     * Reject incoming purchase order by supplier with mandatory reason.
     */
    public function rejectOrderBySupplier(int $poId, User $user, string $reason): PurchaseOrder
    {
        return DB::transaction(function () use ($poId, $user, $reason) {
            /** @var PurchaseOrder $po */
            $po = PurchaseOrder::with(['items.supplierProduct', 'restaurant', 'supplier', 'confirmation'])
                ->lockForUpdate()
                ->findOrFail($poId);

            // Ownership check
            if (!$user->isAdmin()) {
                throw ValidationException::withMessages([
                    'authorization' => ['Hanya Admin yang memiliki hak untuk menolak pesanan pembelian.']
                ]);
            }

            // Only SUBMITTED can be rejected
            if ($po->status !== 'SUBMITTED') {
                throw ValidationException::withMessages([
                    'status' => ["Purchase Order berstatus {$po->status} tidak dapat ditolak. Hanya status SUBMITTED yang dapat ditolak."]
                ]);
            }

            // Prevent duplicate confirmation/rejection
            if ($po->confirmation) {
                throw ValidationException::withMessages([
                    'confirmation' => ['Purchase Order ini sudah pernah dikonfirmasi atau ditolak sebelumnya.']
                ]);
            }

            $oldStatus = $po->status;

            // Release reserved stock exactly once
            foreach ($po->items as $item) {
                $sp = SupplierProduct::where('id', $item->supplier_product_id)
                    ->lockForUpdate()
                    ->first();

                if ($sp && (float)$sp->reserved_stock > 0) {
                    $qty = (float)$item->ordered_quantity;
                    $oldReserved = (float)$sp->reserved_stock;
                    $releaseQty = min($qty, $oldReserved);
                    $newReserved = $oldReserved - $releaseQty;

                    $sp->reserved_stock = $newReserved;
                    $sp->save();

                    InventoryLog::create([
                        'supplier_product_id' => $sp->id,
                        'transaction_type' => 'RELEASE_RESERVED',
                        'quantity_change' => -$releaseQty,
                        'physical_stock_before' => $sp->physical_stock,
                        'physical_stock_after' => $sp->physical_stock,
                        'reserved_stock_before' => $oldReserved,
                        'reserved_stock_after' => $newReserved,
                        'reference_number' => $po->po_number,
                        'notes' => "Pelepasan stok terpesan karena penolakan supplier untuk PO {$po->po_number}: {$reason}",
                        'created_by' => $user->id,
                    ]);
                }
            }

            // Update PO status & rejection reason
            $po->status = 'REJECTED';
            $po->rejection_reason = $reason;
            $po->save();

            // Record in order_confirmations
            OrderConfirmation::create([
                'purchase_order_id' => $po->id,
                'confirmed_by_user_id' => $user->id,
                'confirmation_type' => 'REJECTION',
                'confirmation_date' => now(),
                'notes' => $reason,
            ]);

            // Activity log
            ActivityLog::create([
                'user_id' => $user->id,
                'action' => 'REJECT_PURCHASE_ORDER',
                'subject_type' => PurchaseOrder::class,
                'subject_id' => $po->id,
                'old_values' => ['status' => $oldStatus],
                'new_values' => ['status' => 'REJECTED', 'reason' => $reason],
                'ip_address' => request()->ip(),
                'user_agent' => request()->userAgent(),
            ]);

            // Notify restaurant
            if ($po->restaurant?->user_id) {
                Notification::create([
                    'user_id' => $po->restaurant->user_id,
                    'title' => 'Pesanan Ditolak Supplier',
                    'message' => "Purchase Order {$po->po_number} ditolak oleh supplier dengan alasan: {$reason}",
                    'type' => 'WARNING',
                    'action_url' => '/purchase-orders',
                    'is_read' => false,
                ]);
            }

            return $po->fresh(['restaurant', 'supplier', 'items.supplierProduct.product', 'confirmation.confirmedByUser']);
        });
    }

    /**
     * Quick confirm a SUBMITTED order if all items have sufficient available stock.
     */
    public function quickConfirmOrder(int $poId, User $user): PurchaseOrder
    {
        if (!$user->isAdmin()) {
            throw ValidationException::withMessages([
                'authorization' => ['Hanya Admin yang memiliki hak untuk melakukan konfirmasi cepat.']
            ]);
        }

        // Delegate to confirmOrderBySupplier without custom items (defaults to ordered_quantity for all items)
        // which validates available_stock >= ordered_quantity inside DB::transaction + lockForUpdate().
        return $this->confirmOrderBySupplier(
            $poId,
            $user,
            'Disetujui cepat sesuai permintaan.'
        );
    }

    /**
     * Bulk confirm selected SUBMITTED orders sequentially (oldest to newest),
     * each in its own DB transaction so stock deductions apply sequentially.
     * Orders with insufficient stock or invalid state are skipped and reported.
     */
    public function bulkConfirmOrders(array $poIds, User $user): array
    {
        if (!$user->isAdmin()) {
            throw ValidationException::withMessages([
                'authorization' => ['Hanya Admin yang memiliki hak untuk melakukan konfirmasi massal.']
            ]);
        }

        $uniqueIds = array_values(array_unique(array_map('intval', $poIds)));
        if (empty($uniqueIds)) {
            return ['confirmed' => [], 'skipped' => []];
        }

        // Process oldest to newest
        $orders = PurchaseOrder::whereIn('id', $uniqueIds)
            ->orderBy('created_at', 'asc')
            ->orderBy('id', 'asc')
            ->get(['id', 'po_number']);

        $confirmed = [];
        $skipped = [];

        foreach ($orders as $orderRef) {
            try {
                $po = DB::transaction(function () use ($orderRef, $user) {
                    /** @var PurchaseOrder $po */
                    $po = PurchaseOrder::with(['items', 'restaurant', 'supplier', 'confirmation'])
                        ->lockForUpdate()
                        ->findOrFail($orderRef->id);

                    if ($po->status !== 'SUBMITTED' || $po->confirmation) {
                        throw new \RuntimeException("Status pesanan saat ini adalah {$po->status} atau sudah diproses sebelumnya.");
                    }

                    // Lock all supplier products in deterministic order to avoid deadlocks
                    $spIds = $po->items->pluck('supplier_product_id')->unique()->sort()->values()->all();
                    $lockedProducts = SupplierProduct::with('product')
                        ->whereIn('id', $spIds)
                        ->lockForUpdate()
                        ->get()
                        ->keyBy('id');

                    // Check full stock availability for every item
                    $insufficientReasons = [];
                    foreach ($po->items as $item) {
                        /** @var SupplierProduct|null $sp */
                        $sp = $lockedProducts->get($item->supplier_product_id);
                        $avail = $sp ? (float)$sp->available_stock : 0;
                        $req = (float)$item->ordered_quantity;
                        if (!$sp || !$sp->is_active) {
                            $insufficientReasons[] = "{$item->item_name_snapshot} (produk nonaktif)";
                        } elseif ($avail < $req) {
                            $insufficientReasons[] = "{$item->item_name_snapshot} (tersedia {$avail} {$sp->unit}, diminta {$req} {$item->unit})";
                        }
                    }

                    if (!empty($insufficientReasons)) {
                        throw new \RuntimeException('Perlu ditinjau manual: stok tidak cukup untuk ' . implode('; ', $insufficientReasons));
                    }

                    // All sufficient -> deduct stock & confirm
                    $newConfirmedTotal = 0;
                    foreach ($po->items as $item) {
                        /** @var SupplierProduct $sp */
                        $sp = $lockedProducts->get($item->supplier_product_id);
                        $qty = (float)$item->ordered_quantity;

                        if ($qty > 0) {
                            $oldPhysical = (float)$sp->physical_stock;
                            $newPhysical = $oldPhysical - $qty;
                            $sp->physical_stock = $newPhysical;
                            $sp->save();

                            InventoryLog::create([
                                'supplier_product_id' => $sp->id,
                                'transaction_type' => 'ORDER_CONFIRMATION',
                                'quantity_change' => -$qty,
                                'physical_stock_before' => $oldPhysical,
                                'physical_stock_after' => $newPhysical,
                                'reserved_stock_before' => $sp->reserved_stock,
                                'reserved_stock_after' => $sp->reserved_stock,
                                'reference_number' => $po->po_number,
                                'notes' => "Konfirmasi massal pesanan {$po->po_number} (" . ($po->restaurant?->name ?? 'Restoran') . ")",
                                'created_by' => $user->id,
                            ]);
                        }

                        $itemSubtotal = $qty * (float)$item->unit_price_at_order;
                        $item->confirmed_quantity = $qty;
                        $item->subtotal_price = $itemSubtotal;
                        $item->save();
                        $newConfirmedTotal += $itemSubtotal;
                    }

                    $oldStatus = $po->status;
                    $po->status = 'CONFIRMED';
                    $po->subtotal_amount = $newConfirmedTotal;
                    $po->total_amount = $newConfirmedTotal;
                    $po->save();

                    OrderConfirmation::create([
                        'purchase_order_id' => $po->id,
                        'confirmed_by_user_id' => $user->id,
                        'is_auto_confirmed' => false,
                        'confirmation_type' => 'FULL_APPROVAL',
                        'confirmation_date' => now(),
                        'notes' => 'Disetujui melalui konfirmasi massal Admin.',
                    ]);

                    ActivityLog::create([
                        'user_id' => $user->id,
                        'action' => 'BULK_CONFIRM_PURCHASE_ORDER',
                        'subject_type' => PurchaseOrder::class,
                        'subject_id' => $po->id,
                        'old_values' => ['status' => $oldStatus],
                        'new_values' => ['status' => 'CONFIRMED', 'total_amount' => $newConfirmedTotal],
                        'ip_address' => request()->ip(),
                        'user_agent' => request()->userAgent(),
                    ]);

                    if ($po->restaurant?->user_id) {
                        Notification::create([
                            'user_id' => $po->restaurant->user_id,
                            'title' => 'Pesanan Dikonfirmasi Admin',
                            'message' => "Purchase Order {$po->po_number} telah dikonfirmasi dengan total Rp " . number_format($newConfirmedTotal, 0, ',', '.') . ".",
                            'type' => 'INFO',
                            'action_url' => '/purchase-orders',
                            'is_read' => false,
                        ]);
                    }

                    return $po;
                });

                $confirmed[] = [
                    'id' => $po->id,
                    'po_number' => $po->po_number,
                    'restaurant_name' => $po->restaurant?->name,
                    'total_amount' => (float)$po->total_amount,
                ];
            } catch (\Throwable $e) {
                $skipped[] = [
                    'id' => $orderRef->id,
                    'po_number' => $orderRef->po_number,
                    'reason' => $e->getMessage(),
                ];
            }
        }

        return [
            'confirmed' => $confirmed,
            'skipped' => $skipped,
        ];
    }

    /**
     * Prepare cart items for reordering an existing PO using latest catalog prices.
     * Skips inactive or out-of-stock products and reports them.
     */
    public function getReorderItems(int $poId, User $user): array
    {
        $po = PurchaseOrder::with(['items.supplierProduct.product.category', 'items.supplierProduct.supplier'])
            ->findOrFail($poId);

        if ($user->isRestaurant() && $po->restaurant_id !== $user->restaurant?->id) {
            throw ValidationException::withMessages([
                'authorization' => ['Anda tidak berhak menyalin pesanan milik restoran lain.']
            ]);
        }

        $items = [];
        $unavailableItems = [];

        foreach ($po->items as $item) {
            $sp = $item->supplierProduct;
            if (!$sp || !$sp->is_active || (float)$sp->available_stock <= 0) {
                $unavailableItems[] = [
                    'name' => $item->item_name_snapshot,
                    'reason' => !$sp || !$sp->is_active ? 'Produk nonaktif' : 'Stok habis',
                ];
                continue;
            }

            $items[] = [
                'supplier_product_id' => $sp->id,
                'product_name' => $sp->product?->name ?? $item->item_name_snapshot,
                'sku' => $sp->sku,
                'category_name' => $sp->product?->category?->name,
                'category_slug' => $sp->product?->category?->slug,
                'image_url' => $sp->image_url ?? $sp->product?->image_url,
                'unit_price' => (float)$sp->unit_price, // Always latest catalog price
                'unit' => $sp->unit,
                'ordered_quantity' => (float)$item->ordered_quantity,
                'available_stock' => (float)$sp->available_stock,
                'supplier_id' => $sp->supplier_id,
                'supplier_name' => $sp->supplier?->name ?? 'PT Wiragati Utama',
            ];
        }

        return [
            'po_number' => $po->po_number,
            'items' => $items,
            'unavailable_count' => count($unavailableItems),
            'unavailable_items' => $unavailableItems,
        ];
    }
}

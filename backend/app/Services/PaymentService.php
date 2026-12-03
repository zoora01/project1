<?php

namespace App\Services;

use App\Models\ActivityLog;
use App\Models\GoodsReceipt;
use App\Models\Notification;
use App\Models\Payment;
use App\Models\PaymentProof;
use App\Models\PurchaseOrder;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PaymentService
{
    /**
     * Calculate order billing summary based on reconciled Goods Receipts.
     */
    public function calculateOrderBillingSummary(PurchaseOrder $po): array
    {
        $po->loadMissing(['goodsReceipts', 'payments']);

        $totalPayable = (float)$po->goodsReceipts->sum('final_payable_amount');
        $totalPaid = (float)$po->payments->where('status', 'PAID')->sum('amount_paid');
        $totalPending = (float)$po->payments->where('status', 'PENDING_VERIFICATION')->sum('amount_paid');

        $remainingPayable = max(0, round($totalPayable - $totalPaid - $totalPending, 2));
        $unpaidBalance = max(0, round($totalPayable - $totalPaid, 2));

        $isFullyPaid = $totalPayable > 0 && ($totalPaid >= ($totalPayable - 0.001));
        $hasPendingPayment = $totalPending > 0;

        return [
            'total_goods_receipt_amount' => round($totalPayable, 2),
            'total_paid' => round($totalPaid, 2),
            'total_pending' => round($totalPending, 2),
            'remaining_payable' => $remainingPayable,
            'unpaid_balance' => $unpaidBalance,
            'is_fully_paid' => $isFullyPaid,
            'has_pending_payment' => $hasPendingPayment,
            'goods_receipt_count' => $po->goodsReceipts->count(),
        ];
    }

    /**
     * Get orders with outstanding balance for restaurant.
     */
    public function getUnpaidOrdersForRestaurant(User $user): array
    {
        $query = PurchaseOrder::with(['restaurant', 'supplier', 'goodsReceipts', 'payments'])
            ->has('goodsReceipts')
            ->whereNotIn('status', ['DRAFT', 'CANCELLED', 'REJECTED']);

        if ($user->isRestaurant()) {
            $query->where('restaurant_id', $user->restaurant?->id);
        }

        $orders = $query->orderBy('id', 'desc')->get();

        $result = [];
        foreach ($orders as $order) {
            $billing = $this->calculateOrderBillingSummary($order);

            // Tampilkan order jika belum lunas
            if (!$billing['is_fully_paid']) {
                $supplier = $order->supplier;
                $result[] = [
                    'id' => $order->id,
                    'po_number' => $order->po_number,
                    'order_date' => $order->order_date?->format('Y-m-d'),
                    'po_status' => $order->status,
                    'supplier_id' => $order->supplier_id,
                    'supplier_name' => $supplier?->name,
                    'supplier_bank_name' => $supplier?->bank_name,
                    'supplier_bank_account_number' => $supplier?->bank_account_number,
                    'supplier_bank_account_holder' => $supplier?->bank_account_holder,
                    'total_payable' => $billing['total_goods_receipt_amount'],
                    'total_paid' => $billing['total_paid'],
                    'total_pending' => $billing['total_pending'],
                    'remaining_payable' => $billing['remaining_payable'],
                    'has_pending_payment' => $billing['has_pending_payment'],
                ];
            }
        }

        return $result;
    }

    /**
     * Submit payment with proof for a purchase order.
     */
    public function createPayment(array $data, ?UploadedFile $proofFile, User $user): Payment
    {
        return DB::transaction(function () use ($data, $proofFile, $user) {
            /** @var PurchaseOrder $po */
            $po = PurchaseOrder::with(['restaurant', 'supplier', 'goodsReceipts', 'payments'])
                ->lockForUpdate()
                ->findOrFail($data['purchase_order_id']);

            // 1. Tenant ownership check
            if ($user->isRestaurant() && $po->restaurant_id !== $user->restaurant?->id) {
                throw ValidationException::withMessages([
                    'authorization' => ['Anda tidak memiliki hak untuk mengajukan pembayaran pesanan milik restoran lain.']
                ]);
            }

            // 2. Billing validation
            $billing = $this->calculateOrderBillingSummary($po);

            if ($billing['goods_receipt_count'] === 0 || $billing['total_goods_receipt_amount'] <= 0) {
                throw ValidationException::withMessages([
                    'purchase_order_id' => [
                        'Pembayaran belum dapat diajukan karena belum ada catatan penerimaan barang (Goods Receipt) yang disetujui.'
                    ]
                ]);
            }

            if ($billing['is_fully_paid']) {
                throw ValidationException::withMessages([
                    'purchase_order_id' => ['Purchase Order ini sudah lunas terbayar.']
                ]);
            }

            if ($billing['has_pending_payment']) {
                throw ValidationException::withMessages([
                    'purchase_order_id' => [
                        'Masih ada pembayaran sebelumnya yang sedang menunggu verifikasi Admin. Harap tunggu verifikasi selesai sebelum mengajukan pembayaran baru.'
                    ]
                ]);
            }

            $amountPaid = round((float)$data['amount_paid'], 2);
            if ($amountPaid <= 0) {
                throw ValidationException::withMessages([
                    'amount_paid' => ['Nominal pembayaran harus lebih besar dari 0.']
                ]);
            }

            if ($amountPaid > $billing['remaining_payable']) {
                $remFormatted = number_format($billing['remaining_payable'], 0, ',', '.');
                $paidFormatted = number_format($amountPaid, 0, ',', '.');
                throw ValidationException::withMessages([
                    'amount_paid' => [
                        "Nominal pembayaran (Rp {$paidFormatted}) melebihi sisa tagihan yang harus dibayar (Rp {$remFormatted})."
                    ]
                ]);
            }

            // 3. Generate sequential payment number (PAY/YYYYMMDD/XXXX)
            $datePrefix = 'PAY/' . date('Ymd') . '/';
            $lastPay = Payment::where('payment_number', 'LIKE', "{$datePrefix}%")
                ->orderBy('id', 'desc')
                ->lockForUpdate()
                ->first();

            $nextSeq = 1;
            if ($lastPay && preg_match('/\/(\d+)$/', $lastPay->payment_number, $matches)) {
                $nextSeq = ((int)$matches[1]) + 1;
            }
            $paymentNumber = sprintf('%s%04d', $datePrefix, $nextSeq);

            // 4. Create Payment record
            $payment = Payment::create([
                'payment_number' => $paymentNumber,
                'purchase_order_id' => $po->id,
                'payment_method' => $data['payment_method'],
                'amount_paid' => $amountPaid,
                'payment_date' => $data['payment_date'],
                'reference_number' => $data['reference_number'] ?? null,
                'status' => 'PENDING_VERIFICATION',
                'notes' => $data['notes'] ?? null,
            ]);

            // 5. Store private payment proof file if uploaded
            if ($proofFile) {
                $storedPath = $proofFile->store('payment_proofs', 'local');
                PaymentProof::create([
                    'payment_id' => $payment->id,
                    'file_path' => $storedPath,
                    'file_name' => $proofFile->getClientOriginalName(),
                    'mime_type' => $proofFile->getClientMimeType(),
                    'file_size' => $proofFile->getSize(),
                    'uploaded_at' => now(),
                ]);
            }

            // 6. Audit log
            ActivityLog::create([
                'user_id' => $user->id,
                'action' => 'SUBMIT_PAYMENT',
                'subject_type' => Payment::class,
                'subject_id' => $payment->id,
                'old_values' => null,
                'new_values' => [
                    'payment_number' => $paymentNumber,
                    'po_number' => $po->po_number,
                    'amount_paid' => $amountPaid,
                    'payment_method' => $data['payment_method'],
                    'status' => 'PENDING_VERIFICATION',
                ],
                'ip_address' => request()->ip(),
                'user_agent' => request()->userAgent(),
            ]);

            // 7. Notify Admin/Supplier
            $recipientId = $po->supplier?->user_id ?? User::whereHas('role', fn($q) => $q->where('name', 'ADMIN'))->value('id');
            if ($recipientId) {
                $amountFmt = number_format($amountPaid, 0, ',', '.');
                Notification::create([
                    'user_id' => $recipientId,
                    'title' => 'Pembayaran Masuk Menunggu Verifikasi',
                    'message' => "Restoran {$po->restaurant?->name} telah mengajukan pembayaran sebesar Rp {$amountFmt} untuk PO {$po->po_number} ({$paymentNumber}). Silakan verifikasi bukti transfer.",
                    'type' => 'INFO',
                    'action_url' => '/payments',
                    'is_read' => false,
                ]);
            }

            return $payment->fresh([
                'purchaseOrder.restaurant',
                'purchaseOrder.supplier',
                'proofs',
                'verifiedByUser',
            ]);
        });
    }

    /**
     * Verify payment by supplier.
     */
    public function verifyPayment(int $paymentId, User $user): Payment
    {
        return DB::transaction(function () use ($paymentId, $user) {
            /** @var Payment $payment */
            $payment = Payment::with([
                'purchaseOrder.supplier',
                'purchaseOrder.restaurant',
                'purchaseOrder.goodsReceipts',
                'purchaseOrder.payments',
                'proofs',
            ])
                ->lockForUpdate()
                ->findOrFail($paymentId);

            $po = $payment->purchaseOrder;

            // 1. Ownership & role check
            // Restoran tidak boleh memverifikasi sendiri
            if (!$user->isAdmin()) {
                throw ValidationException::withMessages([
                    'authorization' => ['Hanya Admin yang memiliki hak untuk memverifikasi pembayaran.']
                ]);
            }

            // 2. Status check
            if ($payment->status !== 'PENDING_VERIFICATION') {
                throw ValidationException::withMessages([
                    'status' => [
                        "Hanya pembayaran berstatus PENDING_VERIFICATION yang dapat diverifikasi. Status saat ini: {$payment->status}."
                    ]
                ]);
            }

            // 3. Mark payment as PAID
            $payment->status = 'PAID';
            $payment->verified_by_user_id = $user->id;
            $payment->verified_at = now();
            $payment->rejection_reason = null;
            $payment->save();

            // 4. Check if PO is fully paid and update PO status to COMPLETED if applicable
            $totalPayable = (float)$po->goodsReceipts->sum('final_payable_amount');
            $totalPaid = (float)Payment::where('purchase_order_id', $po->id)
                ->where('status', 'PAID')
                ->sum('amount_paid');

            if ($totalPayable > 0 && ($totalPaid >= ($totalPayable - 0.001))) {
                if ($po->status === 'RECEIVED' || $po->status === 'SHIPPED') {
                    $po->status = 'COMPLETED';
                    $po->save();
                }
            }

            // 5. Audit log
            ActivityLog::create([
                'user_id' => $user->id,
                'action' => 'VERIFY_PAYMENT',
                'subject_type' => Payment::class,
                'subject_id' => $payment->id,
                'old_values' => ['status' => 'PENDING_VERIFICATION'],
                'new_values' => [
                    'status' => 'PAID',
                    'verified_by' => $user->name,
                    'verified_at' => now()->toDateTimeString(),
                    'po_status' => $po->fresh()->status,
                ],
                'ip_address' => request()->ip(),
                'user_agent' => request()->userAgent(),
            ]);

            // 6. Notify Restaurant
            if ($po->restaurant?->user_id) {
                $amountFmt = number_format((float)$payment->amount_paid, 0, ',', '.');
                Notification::create([
                    'user_id' => $po->restaurant->user_id,
                    'title' => 'Pembayaran Telah Diverifikasi Lunas',
                    'message' => "Admin telah menyetujui dan memverifikasi pembayaran {$payment->payment_number} (Rp {$amountFmt}) untuk PO {$po->po_number}.",
                    'type' => 'SUCCESS',
                    'action_url' => '/payments',
                    'is_read' => false,
                ]);
            }

            return $payment->fresh([
                'purchaseOrder.restaurant',
                'purchaseOrder.supplier',
                'proofs',
                'verifiedByUser',
            ]);
        });
    }

    /**
     * Reject payment by supplier with mandatory reason.
     */
    public function rejectPayment(int $paymentId, string $rejectionReason, User $user): Payment
    {
        return DB::transaction(function () use ($paymentId, $rejectionReason, $user) {
            /** @var Payment $payment */
            $payment = Payment::with([
                'purchaseOrder.supplier',
                'purchaseOrder.restaurant',
                'proofs',
            ])
                ->lockForUpdate()
                ->findOrFail($paymentId);

            $po = $payment->purchaseOrder;

            // 1. Ownership & role check
            if (!$user->isAdmin()) {
                throw ValidationException::withMessages([
                    'authorization' => ['Hanya Admin yang memiliki hak untuk memproses penolakan pembayaran.']
                ]);
            }

            // 2. Status check
            if ($payment->status !== 'PENDING_VERIFICATION') {
                throw ValidationException::withMessages([
                    'status' => [
                        "Hanya pembayaran berstatus PENDING_VERIFICATION yang dapat ditolak. Status saat ini: {$payment->status}."
                    ]
                ]);
            }

            $reason = trim($rejectionReason);
            if (empty($reason)) {
                throw ValidationException::withMessages([
                    'rejection_reason' => ['Alasan penolakan pembayaran wajib diisi.']
                ]);
            }

            // 3. Mark payment as REJECTED
            $payment->status = 'REJECTED';
            $payment->verified_by_user_id = $user->id;
            $payment->verified_at = now();
            $payment->rejection_reason = $reason;
            $payment->save();

            // 4. Audit log
            ActivityLog::create([
                'user_id' => $user->id,
                'action' => 'REJECT_PAYMENT',
                'subject_type' => Payment::class,
                'subject_id' => $payment->id,
                'old_values' => ['status' => 'PENDING_VERIFICATION'],
                'new_values' => [
                    'status' => 'REJECTED',
                    'rejection_reason' => $reason,
                    'verified_by' => $user->name,
                ],
                'ip_address' => request()->ip(),
                'user_agent' => request()->userAgent(),
            ]);

            // 5. Notify Restaurant
            if ($po->restaurant?->user_id) {
                Notification::create([
                    'user_id' => $po->restaurant->user_id,
                    'title' => 'Pembayaran Ditolak Admin',
                    'message' => "Pembayaran {$payment->payment_number} untuk PO {$po->po_number} ditolak oleh Admin. Alasan: {$reason}.",
                    'type' => 'WARNING',
                    'action_url' => '/payments',
                    'is_read' => false,
                ]);
            }

            return $payment->fresh([
                'purchaseOrder.restaurant',
                'purchaseOrder.supplier',
                'proofs',
                'verifiedByUser',
            ]);
        });
    }
}

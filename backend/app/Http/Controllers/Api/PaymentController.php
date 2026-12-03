<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\RejectPaymentRequest;
use App\Http\Requests\StorePaymentRequest;
use App\Http\Resources\PaymentResource;
use App\Models\Payment;
use App\Models\PurchaseOrder;
use App\Services\PaymentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;

class PaymentController extends Controller
{
    public function __construct(
        protected PaymentService $paymentService
    ) {}

    /**
     * List payments filtered by role.
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = Payment::with([
            'purchaseOrder.restaurant',
            'purchaseOrder.supplier',
            'proofs',
            'verifiedByUser',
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

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        if ($request->filled('po_id')) {
            $query->where('purchase_order_id', $request->input('po_id'));
        }

        if ($request->filled('q')) {
            $q = $request->input('q');
            $query->where(function ($sub) use ($q) {
                $sub->where('payment_number', 'LIKE', "%{$q}%")
                    ->orWhere('reference_number', 'LIKE', "%{$q}%")
                    ->orWhereHas('purchaseOrder', fn($pq) => $pq->where('po_number', 'LIKE', "%{$q}%"));
            });
        }

        $perPage = (int)$request->input('per_page', 15);
        $payments = $query->orderBy('id', 'desc')->paginate($perPage);

        return response()->json([
            'success' => true,
            'message' => 'Daftar pembayaran berhasil diambil.',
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
     * Get orders with outstanding balance (Restaurant & Admin only).
     */
    public function unpaidOrders(Request $request): JsonResponse
    {
        $user = $request->user();

        if (!$user->isRestaurant() && !$user->isAdmin()) {
            return response()->json([
                'success' => false,
                'message' => 'Akses ditolak. Hanya restoran yang dapat melihat daftar tagihan pesanan.',
            ], 403);
        }

        $orders = $this->paymentService->getUnpaidOrdersForRestaurant($user);

        return response()->json([
            'success' => true,
            'message' => 'Daftar tagihan pesanan berhasil diambil.',
            'data' => $orders,
        ]);
    }

    /**
     * Show payment detail. Enforces tenant ownership.
     */
    public function show(int $id, Request $request): JsonResponse
    {
        $user = $request->user();
        $payment = Payment::with([
            'purchaseOrder.restaurant',
            'purchaseOrder.supplier',
            'proofs',
            'verifiedByUser',
        ])->findOrFail($id);

        $po = $payment->purchaseOrder;

        if ($user->isRestaurant() && $po->restaurant_id !== $user->restaurant?->id) {
            return response()->json([
                'success' => false,
                'message' => 'Akses ditolak. Anda tidak berhak melihat transaksi pembayaran milik restoran lain.',
            ], 403);
        }

        return response()->json([
            'success' => true,
            'message' => 'Detail pembayaran berhasil diambil.',
            'data' => new PaymentResource($payment),
        ]);
    }

    /**
     * Store new payment (Restaurant & Admin only).
     */
    public function store(StorePaymentRequest $request): JsonResponse
    {
        $user = $request->user();

        // Enforce restaurant ownership
        if ($user->isRestaurant()) {
            $po = PurchaseOrder::find($request->input('purchase_order_id'));
            if ($po && $po->restaurant_id !== $user->restaurant?->id) {
                return response()->json([
                    'success' => false,
                    'message' => 'Akses ditolak. Anda tidak berhak mengajukan pembayaran pesanan milik restoran lain.',
                ], 403);
            }
        }

        try {
            $payment = $this->paymentService->createPayment(
                $request->validated(),
                $request->file('proof_file'),
                $user
            );

            return response()->json([
                'success' => true,
                'message' => "Pembayaran {$payment->payment_number} berhasil diajukan dan menunggu verifikasi Admin.",
                'data' => new PaymentResource($payment),
            ], 201);
        } catch (ValidationException $e) {
            return response()->json([
                'success' => false,
                'message' => 'Pengajuan pembayaran gagal.',
                'errors' => $e->errors(),
            ], 422);
        }
    }

    /**
     * Verify payment (Supplier & Admin only).
     */
    public function verify(int $id, Request $request): JsonResponse
    {
        $user = $request->user();

        if (!$user->isAdmin()) {
            return response()->json([
                'success' => false,
                'message' => 'Akses ditolak. Hanya Admin yang dapat memverifikasi pembayaran.',
            ], 403);
        }

        $payment = Payment::with('purchaseOrder')->find($id);
        if (!$payment) {
            return response()->json([
                'success' => false,
                'message' => 'Data pembayaran tidak ditemukan.',
            ], 404);
        }

        try {
            $verified = $this->paymentService->verifyPayment($id, $user);

            return response()->json([
                'success' => true,
                'message' => "Pembayaran {$verified->payment_number} telah berhasil diverifikasi lunas.",
                'data' => new PaymentResource($verified),
            ]);
        } catch (ValidationException $e) {
            return response()->json([
                'success' => false,
                'message' => 'Verifikasi pembayaran gagal.',
                'errors' => $e->errors(),
            ], 422);
        }
    }

    /**
     * Reject payment (Supplier & Admin only).
     */
    public function reject(int $id, RejectPaymentRequest $request): JsonResponse
    {
        $user = $request->user();

        if (!$user->isAdmin()) {
            return response()->json([
                'success' => false,
                'message' => 'Akses ditolak. Hanya Admin yang dapat menolak pembayaran.',
            ], 403);
        }

        $payment = Payment::with('purchaseOrder')->find($id);
        if (!$payment) {
            return response()->json([
                'success' => false,
                'message' => 'Data pembayaran tidak ditemukan.',
            ], 404);
        }

        try {
            $rejected = $this->paymentService->rejectPayment(
                $id,
                $request->input('rejection_reason'),
                $user
            );

            return response()->json([
                'success' => true,
                'message' => "Pembayaran {$rejected->payment_number} telah ditolak.",
                'data' => new PaymentResource($rejected),
            ]);
        } catch (ValidationException $e) {
            return response()->json([
                'success' => false,
                'message' => 'Penolakan pembayaran gagal.',
                'errors' => $e->errors(),
            ], 422);
        }
    }

    /**
     * Download or view private payment proof file.
     */
    public function downloadProof(int $id, Request $request): StreamedResponse|BinaryFileResponse|JsonResponse
    {
        $user = $request->user();
        $payment = Payment::with(['purchaseOrder', 'proofs'])->findOrFail($id);
        $po = $payment->purchaseOrder;

        // Enforce ownership
        if ($user->isRestaurant() && $po->restaurant_id !== $user->restaurant?->id) {
            return response()->json([
                'success' => false,
                'message' => 'Akses ditolak. Anda tidak berhak mengakses bukti transfer restoran lain.',
            ], 403);
        }

        $proof = $payment->proofs->first();
        if (!$proof || !Storage::disk('local')->exists($proof->file_path)) {
            return response()->json([
                'success' => false,
                'message' => 'Berkas bukti pembayaran tidak ditemukan.',
            ], 404);
        }

        return Storage::disk('local')->response(
            $proof->file_path,
            $proof->file_name,
            ['Content-Disposition' => 'inline; filename="' . $proof->file_name . '"']
        );
    }
}

<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StorePaymentRequest extends FormRequest
{
    public function authorize(): bool
    {
        $user = $this->user();
        return $user && ($user->isRestaurant() || $user->isAdmin());
    }

    public function rules(): array
    {
        return [
            'purchase_order_id' => 'required|exists:purchase_orders,id',
            'payment_method' => 'required|in:BANK_TRANSFER,CASH,E_WALLET',
            'amount_paid' => 'required|numeric|gt:0',
            'payment_date' => 'required|date',
            'reference_number' => 'nullable|string|max:100',
            'notes' => 'nullable|string|max:1000',
            'proof_file' => 'nullable|file|mimes:jpg,jpeg,png,webp,pdf|max:5120',
        ];
    }

    public function messages(): array
    {
        return [
            'purchase_order_id.required' => 'Purchase Order wajib dipilih.',
            'purchase_order_id.exists' => 'Purchase Order tidak ditemukan dalam sistem.',
            'payment_method.required' => 'Metode pembayaran wajib dipilih.',
            'payment_method.in' => 'Metode pembayaran harus salah satu dari: BANK_TRANSFER, CASH, E_WALLET.',
            'amount_paid.required' => 'Nominal pembayaran wajib diisi.',
            'amount_paid.numeric' => 'Nominal pembayaran harus berupa angka.',
            'amount_paid.gt' => 'Nominal pembayaran harus lebih besar dari 0.',
            'payment_date.required' => 'Tanggal pembayaran wajib diisi.',
            'payment_date.date' => 'Format tanggal pembayaran tidak valid.',
            'proof_file.file' => 'Berkas bukti pembayaran harus berupa file yang valid.',
            'proof_file.mimes' => 'Format bukti pembayaran harus berupa JPG, PNG, WEBP, atau PDF.',
            'proof_file.max' => 'Ukuran berkas bukti pembayaran maksimal 5 MB.',
        ];
    }
}

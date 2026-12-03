<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StorePurchaseOrderRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->isRestaurant() || $this->user()?->isAdmin();
    }

    public function rules(): array
    {
        return [
            'expected_delivery_date' => ['required', 'date', 'after_or_equal:today'],
            'delivery_address' => ['nullable', 'string', 'max:500'],
            'status' => ['nullable', 'in:DRAFT,SUBMITTED'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.supplier_product_id' => ['required', 'integer', 'exists:supplier_products,id'],
            'items.*.ordered_quantity' => ['required', 'numeric', 'min:0.01'],
            'items.*.item_notes' => ['nullable', 'string', 'max:255'],
        ];
    }

    public function messages(): array
    {
        return [
            'expected_delivery_date.required' => 'Tanggal ekspektasi pengiriman wajib diisi.',
            'expected_delivery_date.date' => 'Format tanggal pengiriman tidak valid.',
            'expected_delivery_date.after_or_equal' => 'Tanggal pengiriman tidak boleh sebelum tanggal hari ini.',
            'items.required' => 'Keranjang pemesanan harus memuat minimal 1 item produk.',
            'items.min' => 'Keranjang pemesanan harus memuat minimal 1 item produk.',
            'items.*.supplier_product_id.required' => 'Produk pesanan wajib dipilih.',
            'items.*.supplier_product_id.exists' => 'Produk pasokan yang dipilih tidak terdaftar di sistem.',
            'items.*.ordered_quantity.required' => 'Kuantitas pesanan wajib diisi.',
            'items.*.ordered_quantity.min' => 'Kuantitas pesanan harus lebih besar dari 0.',
        ];
    }
}

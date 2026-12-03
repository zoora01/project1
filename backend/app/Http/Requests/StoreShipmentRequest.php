<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreShipmentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool)$this->user()?->isAdmin();
    }

    public function rules(): array
    {
        return [
            'purchase_order_id' => 'required|exists:purchase_orders,id',
            'shipping_date' => 'required|date',
            'courier_name' => 'required|string|max:100',
            'vehicle_number' => 'nullable|string|max:50',
            'driver_name' => 'nullable|string|max:100',
            'tracking_number' => 'nullable|string|max:100',
            'estimated_arrival' => 'nullable|date|after_or_equal:shipping_date',
            'status' => 'nullable|in:PREPARING,IN_TRANSIT',
            'shipping_notes' => 'nullable|string|max:1000',
            'items' => 'required|array|min:1',
            'items.*.purchase_order_item_id' => 'required|exists:purchase_order_items,id',
            'items.*.shipped_quantity' => 'required|numeric|gt:0',
        ];
    }

    public function messages(): array
    {
        return [
            'purchase_order_id.required' => 'ID Purchase Order wajib dipilih.',
            'purchase_order_id.exists' => 'Purchase Order tidak ditemukan dalam sistem.',
            'shipping_date.required' => 'Tanggal pengiriman wajib diisi.',
            'shipping_date.date' => 'Format tanggal pengiriman tidak valid.',
            'courier_name.required' => 'Nama kurir / armada pengiriman wajib diisi.',
            'courier_name.max' => 'Nama kurir maksimal 100 karakter.',
            'estimated_arrival.after_or_equal' => 'Estimasi tiba tidak boleh lebih awal dari tanggal pengiriman.',
            'status.in' => 'Status pengiriman awal hanya boleh PREPARING atau IN_TRANSIT.',
            'items.required' => 'Minimal satu item komoditas harus disertakan dalam pengiriman.',
            'items.min' => 'Pengiriman harus memuat minimal 1 item.',
            'items.*.purchase_order_item_id.required' => 'Item Purchase Order wajib valid.',
            'items.*.purchase_order_item_id.exists' => 'Item Purchase Order tidak ditemukan.',
            'items.*.shipped_quantity.required' => 'Kuantitas kirim wajib diisi.',
            'items.*.shipped_quantity.numeric' => 'Kuantitas kirim harus berupa angka.',
            'items.*.shipped_quantity.gt' => 'Kuantitas kirim harus lebih besar dari 0.',
        ];
    }
}

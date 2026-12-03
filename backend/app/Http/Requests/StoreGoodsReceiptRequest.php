<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreGoodsReceiptRequest extends FormRequest
{
    public function authorize(): bool
    {
        $user = $this->user();
        return $user && ($user->isRestaurant() || $user->isAdmin());
    }

    public function rules(): array
    {
        return [
            'shipment_id' => 'required|exists:shipments,id',
            'received_date' => 'required|date',
            'general_notes' => 'nullable|string|max:1000',
            'items' => 'required|array|min:1',
            'items.*.purchase_order_item_id' => 'required|exists:purchase_order_items,id',
            'items.*.received_good_qty' => 'required|numeric|min:0',
            'items.*.received_damaged_qty' => 'nullable|numeric|min:0',
            'items.*.received_missing_qty' => 'nullable|numeric|min:0',
            'items.*.damage_reason' => 'nullable|string|max:500',
            'items.*.evidence_photo_url' => 'nullable|string|max:255',
        ];
    }

    public function messages(): array
    {
        return [
            'shipment_id.required' => 'Pengiriman wajib dipilih.',
            'shipment_id.exists' => 'Pengiriman tidak ditemukan dalam sistem.',
            'received_date.required' => 'Tanggal dan waktu penerimaan barang wajib diisi.',
            'received_date.date' => 'Format tanggal penerimaan tidak valid.',
            'items.required' => 'Rincian item penerimaan wajib disertakan.',
            'items.min' => 'Minimal 1 item penerimaan harus disertakan.',
            'items.*.purchase_order_item_id.required' => 'ID item pesanan wajib disertakan.',
            'items.*.purchase_order_item_id.exists' => 'Item pesanan tidak ditemukan.',
            'items.*.received_good_qty.required' => 'Jumlah barang baik wajib diisi.',
            'items.*.received_good_qty.numeric' => 'Jumlah barang baik harus berupa angka.',
            'items.*.received_good_qty.min' => 'Jumlah barang baik tidak boleh negatif.',
            'items.*.received_damaged_qty.numeric' => 'Jumlah barang rusak harus berupa angka.',
            'items.*.received_damaged_qty.min' => 'Jumlah barang rusak tidak boleh negatif.',
            'items.*.received_missing_qty.numeric' => 'Jumlah barang kurang harus berupa angka.',
            'items.*.received_missing_qty.min' => 'Jumlah barang kurang tidak boleh negatif.',
        ];
    }
}

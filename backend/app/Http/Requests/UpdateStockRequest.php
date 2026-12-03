<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateStockRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool)$this->user()?->isAdmin();
    }

    public function rules(): array
    {
        return [
            'physical_stock' => ['required', 'numeric', 'min:0'],
            'minimum_stock' => ['nullable', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:500'],
        ];
    }

    public function messages(): array
    {
        return [
            'physical_stock.required' => 'Jumlah stok fisik wajib diisi.',
            'physical_stock.numeric' => 'Stok fisik harus berupa angka numerik.',
            'physical_stock.min' => 'Stok fisik tidak boleh bernilai negatif.',
            'minimum_stock.numeric' => 'Batas stok minimum harus berupa angka.',
            'minimum_stock.min' => 'Batas stok minimum tidak boleh negatif.',
        ];
    }
}

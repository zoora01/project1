<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateSupplierProductRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool)$this->user()?->isAdmin();
    }

    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'nullable', 'string', 'max:150'],
            'category_id' => ['sometimes', 'nullable', 'exists:categories,id'],
            'sku' => ['sometimes', 'nullable', 'string', 'max:50'],
            'unit' => ['sometimes', 'required', 'string', 'max:30'],
            'stock_unit' => ['nullable', 'string', 'max:30'],
            'minimum_stock' => ['sometimes', 'nullable', 'numeric', 'min:0'],
            'perishability' => ['sometimes', 'nullable', 'in:high,medium,low'],
            'description' => ['nullable', 'string', 'max:500'],
            'is_active' => ['sometimes', 'required', 'boolean'],
        ];
    }

    public function messages(): array
    {
        return [
            'unit.required' => 'Satuan produk wajib diisi.',
            'minimum_stock.numeric' => 'Batas stok minimum harus berupa angka.',
            'minimum_stock.min' => 'Batas stok minimum tidak boleh bernilai negatif.',
        ];
    }
}

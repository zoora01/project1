<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreSupplierProductRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool)$this->user()?->isAdmin();
    }

    public function rules(): array
    {
        return [
            'product_id' => ['nullable', 'exists:products,id'],
            'name' => ['required_without:product_id', 'nullable', 'string', 'max:150'],
            'category_id' => ['required_without:product_id', 'nullable', 'exists:categories,id'],
            'sku' => ['required', 'string', 'max:50'],
            'unit_price' => ['required', 'numeric', 'min:1'],
            'unit' => ['required', 'string', 'max:30'],
            'stock_unit' => ['nullable', 'string', 'max:30'],
            'physical_stock' => ['required', 'numeric', 'min:0'],
            'minimum_stock' => ['nullable', 'numeric', 'min:0'],
            'perishability' => ['nullable', 'in:high,medium,low'],
            'description' => ['nullable', 'string', 'max:500'],
            'is_active' => ['nullable', 'boolean'],
        ];
    }

    public function messages(): array
    {
        return [
            'product_id.required' => 'Pilih produk master yang akan dipasok.',
            'product_id.exists' => 'Produk yang dipilih tidak valid.',
            'sku.required' => 'Kode SKU wajib diisi.',
            'unit_price.required' => 'Harga satuan wajib diisi.',
            'unit_price.min' => 'Harga satuan minimal Rp 1.',
            'unit.required' => 'Satuan produk wajib diisi.',
            'physical_stock.required' => 'Stok fisik awal wajib diisi.',
            'physical_stock.min' => 'Stok fisik tidak boleh bernilai negatif.',
        ];
    }
}

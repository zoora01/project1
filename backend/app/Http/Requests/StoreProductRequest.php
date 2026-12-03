<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreProductRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->isAdmin() ?? false;
    }

    public function rules(): array
    {
        return [
            'category_id' => ['required', 'exists:categories,id'],
            'name' => ['required', 'string', 'max:150', 'unique:products,name'],
            'default_unit' => ['required', 'string', 'max:30'],
            'perishability' => ['required', 'in:high,medium,low'],
            'description' => ['nullable', 'string', 'max:1000'],
            'image' => ['nullable', 'file', 'image', 'mimes:jpeg,jpg,png,webp', 'max:2048'],
            'is_active' => ['nullable', 'boolean'],
        ];
    }

    public function messages(): array
    {
        return [
            'category_id.required' => 'Kategori produk wajib dipilih.',
            'category_id.exists' => 'Kategori yang dipilih tidak valid.',
            'name.required' => 'Nama produk wajib diisi.',
            'name.unique' => 'Nama produk ini sudah terdaftar di master data.',
            'default_unit.required' => 'Satuan default produk wajib diisi.',
            'perishability.required' => 'Tingkat ketahanan/perishability wajib ditentukan.',
            'perishability.in' => 'Pilihan perishability harus: high, medium, atau low.',
            'image.file' => 'File gambar tidak valid.',
            'image.image' => 'File yang diunggah harus berupa gambar.',
            'image.mimes' => 'Format gambar harus berupa JPG, JPEG, PNG, atau WebP.',
            'image.max' => 'Ukuran file gambar maksimal 2 MB (2048 KB).',
        ];
    }
}

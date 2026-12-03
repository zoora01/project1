<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdatePriceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool)$this->user()?->isAdmin();
    }

    public function rules(): array
    {
        return [
            'unit_price' => ['required', 'numeric', 'min:1'],
            'notes' => ['nullable', 'string', 'max:500'],
        ];
    }

    public function messages(): array
    {
        return [
            'unit_price.required' => 'Harga satuan wajib diisi.',
            'unit_price.numeric' => 'Harga satuan harus berupa angka numerik.',
            'unit_price.min' => 'Harga satuan minimal Rp 1.',
        ];
    }
}

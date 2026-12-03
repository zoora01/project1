<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ActivityLogResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        // Sanitize any accidental sensitive fields in JSON values
        $sanitize = function ($values) {
            if (!is_array($values)) {
                return $values;
            }
            $sensitiveKeys = ['password', 'password_confirmation', 'token', 'remember_token', 'secret'];
            foreach ($sensitiveKeys as $key) {
                if (array_key_exists($key, $values)) {
                    $values[$key] = '********';
                }
            }
            return $values;
        };

        $subjectShortName = class_basename($this->subject_type);

        return [
            'id' => $this->id,
            'user_id' => $this->user_id,
            'user_name' => $this->user?->name,
            'user_email' => $this->user?->email,
            'user_role' => $this->user?->role?->name,
            'action' => $this->action,
            'action_label' => $this->formatActionLabel($this->action),
            'subject_type' => $this->subject_type,
            'subject_name' => $subjectShortName,
            'subject_id' => $this->subject_id,
            'old_values' => $sanitize($this->old_values),
            'new_values' => $sanitize($this->new_values),
            'ip_address' => $this->ip_address,
            'user_agent' => $this->user_agent,
            'created_at' => $this->created_at?->toISOString(),
            'created_at_human' => $this->created_at?->diffForHumans(),
        ];
    }

    private function formatActionLabel(string $action): string
    {
        return match ($action) {
            'LOGIN' => 'Masuk Sistem (Login)',
            'LOGOUT' => 'Keluar Sistem (Logout)',
            'CREATE_PURCHASE_ORDER' => 'Membuat Purchase Order',
            'SUBMIT_PURCHASE_ORDER' => 'Mengirim Purchase Order',
            'CONFIRM_PURCHASE_ORDER' => 'Mengonfirmasi Purchase Order',
            'REJECT_PURCHASE_ORDER' => 'Menolak Purchase Order',
            'CANCEL_PURCHASE_ORDER' => 'Membatalkan Purchase Order',
            'CREATE_SHIPMENT' => 'Membuat Surat Jalan Pengiriman',
            'DISPATCH_SHIPMENT' => 'Mengirim Barang (In Transit)',
            'ARRIVE_SHIPMENT' => 'Barang Tiba di Lokasi',
            'CREATE_GOODS_RECEIPT' => 'Penerimaan Barang (Goods Receipt)',
            'CREATE_PAYMENT' => 'Mengajukan Pembayaran',
            'VERIFY_PAYMENT' => 'Verifikasi Pembayaran Lunas',
            'REJECT_PAYMENT' => 'Menolak Bukti Pembayaran',
            'UPDATE_STOCK' => 'Pembaruan Stok Barang',
            'UPDATE_PRICE' => 'Pembaruan Harga Produk',
            default => str_replace('_', ' ', $action),
        };
    }
}

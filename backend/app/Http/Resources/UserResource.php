<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UserResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'role' => $this->role?->name,
            'role_display' => $this->role?->display_name,
            'phone_number' => $this->phone_number,
            'avatar_url' => $this->avatar_url,
            'is_active' => $this->is_active,
            'restaurant' => $this->restaurant ? [
                'id' => $this->restaurant->id,
                'name' => $this->restaurant->name,
                'code' => $this->restaurant->code,
                'address' => $this->restaurant->address,
                'phone_number' => $this->restaurant->phone_number,
            ] : null,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}

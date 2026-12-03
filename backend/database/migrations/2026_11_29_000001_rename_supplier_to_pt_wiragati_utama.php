<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Update supplier name from 'CV WIRAGATI UTAMA' to 'PT Wiragati Utama'
     * without creating new rows or touching other data.
     */
    public function up(): void
    {
        DB::table('suppliers')
            ->whereRaw('LOWER(name) = ?', ['cv wiragati utama'])
            ->update([
                'name' => 'PT Wiragati Utama',
                'updated_at' => now(),
            ]);
    }

    /**
     * Reverse the migration.
     */
    public function down(): void
    {
        DB::table('suppliers')
            ->where('name', 'PT Wiragati Utama')
            ->update([
                'name' => 'CV WIRAGATI UTAMA',
                'updated_at' => now(),
            ]);
    }
};


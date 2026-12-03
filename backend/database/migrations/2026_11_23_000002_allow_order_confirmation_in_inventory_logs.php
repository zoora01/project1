<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        DB::statement("ALTER TABLE inventory_logs MODIFY COLUMN transaction_type VARCHAR(50) NOT NULL");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        DB::statement("ALTER TABLE inventory_logs MODIFY COLUMN transaction_type ENUM('RESTOCK', 'RESERVED', 'RELEASE_RESERVED', 'SHIPMENT_OUT', 'MANUAL_ADJUSTMENT') NOT NULL");
    }
};


<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('shipments', function (Blueprint $table) {
            $table->id();
            $table->string('shipment_number')->unique();
            $table->foreignId('purchase_order_id')->constrained('purchase_orders')->onDelete('cascade');
            $table->dateTime('shipping_date');
            $table->string('courier_name'); // Armada Toko / Deliveree / Lalamove
            $table->string('vehicle_number')->nullable(); // e.g. B 1234 WRT
            $table->string('driver_name')->nullable();
            $table->string('tracking_number')->nullable();
            $table->dateTime('estimated_arrival')->nullable();
            $table->enum('status', ['PREPARING', 'IN_TRANSIT', 'ARRIVED'])->default('PREPARING');
            $table->text('shipping_notes')->nullable();
            $table->timestamps();
        });

        Schema::create('shipment_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('shipment_id')->constrained('shipments')->onDelete('cascade');
            $table->foreignId('purchase_order_item_id')->constrained('purchase_order_items')->onDelete('cascade');
            $table->decimal('shipped_quantity', 10, 2);
            $table->timestamps();

            $table->unique(['shipment_id', 'purchase_order_item_id'], 'si_shipment_poi_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('shipment_items');
        Schema::dropIfExists('shipments');
    }
};

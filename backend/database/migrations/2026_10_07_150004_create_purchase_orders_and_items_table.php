<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('purchase_orders', function (Blueprint $table) {
            $table->id();
            $table->string('po_number')->unique();
            $table->foreignId('restaurant_id')->constrained('restaurants')->onDelete('cascade');
            $table->foreignId('supplier_id')->constrained('suppliers')->onDelete('cascade');
            $table->date('order_date');
            $table->date('expected_delivery_date')->nullable();
            $table->enum('status', [
                'DRAFT',
                'SUBMITTED',
                'CONFIRMED',
                'PROCESSING',
                'SHIPPED',
                'RECEIVED',
                'COMPLETED',
                'REJECTED',
                'CANCELLED'
            ])->default('DRAFT');
            $table->decimal('subtotal_amount', 15, 2)->default(0);
            $table->decimal('tax_amount', 15, 2)->default(0);
            $table->decimal('shipping_cost', 15, 2)->default(0);
            $table->decimal('total_amount', 15, 2)->default(0);
            $table->text('notes')->nullable();
            $table->text('rejection_reason')->nullable();
            $table->timestamps();

            $table->index(['restaurant_id', 'status']);
            $table->index(['supplier_id', 'status']);
        });

        Schema::create('purchase_order_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('purchase_order_id')->constrained('purchase_orders')->onDelete('cascade');
            $table->foreignId('supplier_product_id')->constrained('supplier_products')->onDelete('cascade');
            $table->string('item_name_snapshot');
            $table->decimal('unit_price_at_order', 12, 2);
            $table->string('unit');
            $table->decimal('ordered_quantity', 10, 2);
            $table->decimal('confirmed_quantity', 10, 2)->nullable();
            $table->decimal('subtotal_price', 15, 2);
            $table->text('item_notes')->nullable();
            $table->timestamps();

            $table->unique(['purchase_order_id', 'supplier_product_id'], 'poi_po_sp_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('purchase_order_items');
        Schema::dropIfExists('purchase_orders');
    }
};

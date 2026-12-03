<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('supplier_products', function (Blueprint $table) {
            $table->id();
            $table->foreignId('supplier_id')->constrained('suppliers')->onDelete('cascade');
            $table->foreignId('product_id')->constrained('products')->onDelete('cascade');
            $table->string('sku');
            $table->decimal('unit_price', 12, 2);
            $table->string('unit'); // Kg, Pack, Btl, Pcs, Roll, Krg, etc.
            $table->string('stock_unit')->default('Kg');
            $table->decimal('physical_stock', 10, 2)->default(0);
            $table->decimal('reserved_stock', 10, 2)->default(0);
            $table->decimal('available_stock', 10, 2)->storedAs('physical_stock - reserved_stock');
            $table->decimal('minimum_stock', 10, 2)->default(5.00);
            $table->string('perishability')->default('medium'); // high, medium, low
            $table->boolean('is_active')->default(true);
            $table->text('description')->nullable();
            $table->timestamps();

            $table->unique(['supplier_id', 'product_id']);
            $table->unique(['supplier_id', 'sku']);
            $table->index('available_stock');
        });

        Schema::create('inventory_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('supplier_product_id')->constrained('supplier_products')->onDelete('cascade');
            $table->enum('transaction_type', ['RESTOCK', 'RESERVED', 'RELEASE_RESERVED', 'SHIPMENT_OUT', 'MANUAL_ADJUSTMENT']);
            $table->decimal('quantity_change', 10, 2);
            $table->decimal('physical_stock_before', 10, 2);
            $table->decimal('physical_stock_after', 10, 2);
            $table->decimal('reserved_stock_before', 10, 2);
            $table->decimal('reserved_stock_after', 10, 2);
            $table->string('reference_number')->nullable();
            $table->text('notes')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('inventory_logs');
        Schema::dropIfExists('supplier_products');
    }
};

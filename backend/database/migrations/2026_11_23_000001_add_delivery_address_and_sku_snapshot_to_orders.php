<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('purchase_orders', 'delivery_address')) {
            Schema::table('purchase_orders', function (Blueprint $table) {
                $table->text('delivery_address')->nullable()->after('expected_delivery_date');
            });
        }

        if (!Schema::hasColumn('purchase_order_items', 'item_sku_snapshot')) {
            Schema::table('purchase_order_items', function (Blueprint $table) {
                $table->string('item_sku_snapshot', 50)->nullable()->after('supplier_product_id');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('purchase_order_items', 'item_sku_snapshot')) {
            Schema::table('purchase_order_items', function (Blueprint $table) {
                $table->dropColumn('item_sku_snapshot');
            });
        }

        if (Schema::hasColumn('purchase_orders', 'delivery_address')) {
            Schema::table('purchase_orders', function (Blueprint $table) {
                $table->dropColumn('delivery_address');
            });
        }
    }
};


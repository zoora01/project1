<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('goods_receipts', function (Blueprint $table) {
            $table->id();
            $table->string('gr_number')->unique();
            $table->foreignId('purchase_order_id')->constrained('purchase_orders')->onDelete('cascade');
            $table->foreignId('shipment_id')->nullable()->constrained('shipments')->nullOnDelete();
            $table->dateTime('received_date');
            $table->foreignId('received_by_user_id')->constrained('users')->onDelete('cascade');
            $table->enum('overall_condition', ['GOOD', 'ISSUES_FOUND'])->default('GOOD');
            $table->decimal('final_payable_amount', 15, 2)->default(0);
            $table->text('general_notes')->nullable();
            $table->timestamps();
        });

        Schema::create('goods_receipt_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('goods_receipt_id')->constrained('goods_receipts')->onDelete('cascade');
            $table->foreignId('purchase_order_item_id')->constrained('purchase_order_items')->onDelete('cascade');
            $table->decimal('ordered_qty', 10, 2);
            $table->decimal('shipped_qty', 10, 2);
            $table->decimal('received_good_qty', 10, 2);
            $table->decimal('received_damaged_qty', 10, 2)->default(0);
            $table->decimal('received_missing_qty', 10, 2)->default(0);
            $table->text('damage_reason')->nullable();
            $table->string('evidence_photo_url')->nullable();
            $table->timestamps();

            $table->unique(['goods_receipt_id', 'purchase_order_item_id'], 'gri_gr_poi_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('goods_receipt_items');
        Schema::dropIfExists('goods_receipts');
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('order_confirmations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('purchase_order_id')->unique()->constrained('purchase_orders')->onDelete('cascade');
            $table->foreignId('confirmed_by_user_id')->constrained('users')->onDelete('cascade');
            $table->enum('confirmation_type', ['FULL_APPROVAL', 'PARTIAL_APPROVAL', 'REJECTION']);
            $table->dateTime('confirmation_date');
            $table->text('notes')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('order_confirmations');
    }
};

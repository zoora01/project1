<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('restaurants', function (Blueprint $table) {
            if (!Schema::hasColumn('restaurants', 'auto_confirm_po')) {
                $table->boolean('auto_confirm_po')->default(false)->after('is_active');
            }
        });

        Schema::table('order_confirmations', function (Blueprint $table) {
            $table->foreignId('confirmed_by_user_id')->nullable()->change();
            if (!Schema::hasColumn('order_confirmations', 'is_auto_confirmed')) {
                $table->boolean('is_auto_confirmed')->default(false)->after('confirmed_by_user_id');
            }
        });
    }

    public function down(): void
    {
        Schema::table('restaurants', function (Blueprint $table) {
            if (Schema::hasColumn('restaurants', 'auto_confirm_po')) {
                $table->dropColumn('auto_confirm_po');
            }
        });

        Schema::table('order_confirmations', function (Blueprint $table) {
            if (Schema::hasColumn('order_confirmations', 'is_auto_confirmed')) {
                $table->dropColumn('is_auto_confirmed');
            }
        });
    }
};


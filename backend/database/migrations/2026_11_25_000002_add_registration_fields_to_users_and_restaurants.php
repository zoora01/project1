<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            if (!Schema::hasColumn('users', 'account_status')) {
                $table->enum('account_status', ['PENDING', 'ACTIVE', 'REJECTED', 'SUSPENDED'])
                    ->default('ACTIVE')
                    ->after('is_active');
            }
            if (!Schema::hasColumn('users', 'rejection_reason')) {
                $table->text('rejection_reason')->nullable()->after('account_status');
            }
            if (!Schema::hasColumn('users', 'approved_by_user_id')) {
                $table->foreignId('approved_by_user_id')
                    ->nullable()
                    ->after('rejection_reason')
                    ->constrained('users')
                    ->nullOnDelete();
            }
            if (!Schema::hasColumn('users', 'approved_at')) {
                $table->timestamp('approved_at')->nullable()->after('approved_by_user_id');
            }
        });

        // Sync existing inactive users to SUSPENDED if any
        DB::table('users')->where('is_active', false)->where('account_status', 'ACTIVE')->update([
            'account_status' => 'SUSPENDED',
        ]);

        Schema::table('restaurants', function (Blueprint $table) {
            if (!Schema::hasColumn('restaurants', 'business_type')) {
                $table->string('business_type', 50)->nullable()->after('name');
            }
            if (!Schema::hasColumn('restaurants', 'pic_position')) {
                $table->string('pic_position', 100)->nullable()->after('contact_person');
            }
            if (!Schema::hasColumn('restaurants', 'document_path')) {
                $table->string('document_path', 255)->nullable()->after('auto_confirm_po');
            }
            if (!Schema::hasColumn('restaurants', 'document_original_name')) {
                $table->string('document_original_name', 255)->nullable()->after('document_path');
            }
        });
    }

    public function down(): void
    {
        Schema::table('restaurants', function (Blueprint $table) {
            $cols = array_filter(
                ['business_type', 'pic_position', 'document_path', 'document_original_name'],
                fn($c) => Schema::hasColumn('restaurants', $c)
            );
            if (!empty($cols)) {
                $table->dropColumn($cols);
            }
        });

        Schema::table('users', function (Blueprint $table) {
            if (Schema::hasColumn('users', 'approved_by_user_id')) {
                $table->dropForeign(['approved_by_user_id']);
            }
            $cols = array_filter(
                ['account_status', 'rejection_reason', 'approved_by_user_id', 'approved_at'],
                fn($c) => Schema::hasColumn('users', $c)
            );
            if (!empty($cols)) {
                $table->dropColumn($cols);
            }
        });
    }
};


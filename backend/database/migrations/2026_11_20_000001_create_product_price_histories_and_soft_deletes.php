<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Add softDeletes to products if not exists
        if (!Schema::hasColumn('products', 'deleted_at')) {
            Schema::table('products', function (Blueprint $table) {
                $table->softDeletes()->after('updated_at');
            });
        }

        // 2. Add softDeletes to supplier_products if not exists
        if (!Schema::hasColumn('supplier_products', 'deleted_at')) {
            Schema::table('supplier_products', function (Blueprint $table) {
                $table->softDeletes()->after('updated_at');
            });
        }

        // 3. Create product_price_histories table
        if (!Schema::hasTable('product_price_histories')) {
            Schema::create('product_price_histories', function (Blueprint $table) {
                $table->id();
                $table->foreignId('supplier_product_id')->constrained('supplier_products')->onDelete('cascade');
                $table->decimal('old_price', 12, 2)->default(0);
                $table->decimal('new_price', 12, 2);
                $table->string('notes')->nullable();
                $table->foreignId('changed_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();

                $table->index('supplier_product_id');
                $table->index('created_at');
            });

            // Seed initial price history from existing supplier_products
            $adminUser = DB::table('users')->where('email', 'admin@supplyflow.test')->first()
                ?? DB::table('users')->first();
            $adminId = $adminUser ? $adminUser->id : null;

            $now = now();
            $existingProducts = DB::table('supplier_products')->get(['id', 'unit_price']);
            $inserts = [];
            foreach ($existingProducts as $p) {
                $inserts[] = [
                    'supplier_product_id' => $p->id,
                    'old_price' => 0.00,
                    'new_price' => (float)$p->unit_price,
                    'notes' => 'Harga awal produk dari Price List Mei 2025',
                    'changed_by' => $adminId,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }

            if (!empty($inserts)) {
                foreach (array_chunk($inserts, 100) as $chunk) {
                    DB::table('product_price_histories')->insert($chunk);
                }
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('product_price_histories');

        if (Schema::hasColumn('supplier_products', 'deleted_at')) {
            Schema::table('supplier_products', function (Blueprint $table) {
                $table->dropSoftDeletes();
            });
        }

        if (Schema::hasColumn('products', 'deleted_at')) {
            Schema::table('products', function (Blueprint $table) {
                $table->dropSoftDeletes();
            });
        }
    }
};


<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     *
     * Step 1: Lepas constraint onDelete('cascade') pada suppliers.user_id
     *         agar saat user SUPPLIER dihapus, data suppliers/supplier_products
     *         tidak ikut terhapus secara otomatis.
     * Step 2: Jadikan suppliers.user_id nullable.
     * Step 3: Set user_id = NULL untuk semua supplier yang masih terhubung
     *         ke akun user ber-role SUPPLIER.
     * Step 4: Hapus akun user ber-role SUPPLIER.
     * Step 5: Hapus row role SUPPLIER dari tabel roles.
     */
    public function up(): void
    {
        // --- Step 1 & 2: Ubah foreign key suppliers.user_id ---
        // Drop existing FK constraint (nama konvensional Laravel)
        Schema::table('suppliers', function (Blueprint $table) {
            $table->dropForeign(['user_id']);
            $table->unsignedBigInteger('user_id')->nullable()->change();
            $table->foreign('user_id')
                ->references('id')
                ->on('users')
                ->onDelete('set null');  // Tidak lagi CASCADE
        });

        // --- Step 3: Lepas relasi supplier dari akun user SUPPLIER ---
        DB::statement("
            UPDATE suppliers
            SET user_id = NULL
            WHERE user_id IN (
                SELECT u.id FROM users u
                INNER JOIN roles r ON r.id = u.role_id
                WHERE r.name = 'SUPPLIER'
            )
        ");

        // --- Step 4: Hapus akun user ber-role SUPPLIER ---
        DB::statement("
            DELETE FROM users
            WHERE role_id = (
                SELECT id FROM roles WHERE name = 'SUPPLIER' LIMIT 1
            )
        ");

        // --- Step 5: Hapus role SUPPLIER ---
        DB::statement("
            DELETE FROM roles WHERE name = 'SUPPLIER'
        ");
    }

    /**
     * Reverse the migrations.
     * Catatan: Pembalikan tidak merestore data user SUPPLIER yang sudah dihapus.
     * Ini hanya mengembalikan struktur FK.
     */
    public function down(): void
    {
        Schema::table('suppliers', function (Blueprint $table) {
            $table->dropForeign(['user_id']);
            $table->unsignedBigInteger('user_id')->nullable(false)->change();
            $table->foreign('user_id')
                ->references('id')
                ->on('users')
                ->onDelete('cascade');
        });
    }
};


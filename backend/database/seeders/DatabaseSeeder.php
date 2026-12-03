<?php

namespace Database\Seeders;

use App\Models\ActivityLog;
use App\Models\Category;
use App\Models\InventoryLog;
use App\Models\Product;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use App\Models\Restaurant;
use App\Models\Role;
use App\Models\Supplier;
use App\Models\SupplierProduct;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        // 1. Roles
        $adminRole = Role::create([
            'name' => 'ADMIN',
            'display_name' => 'Administrator Sistem',
            'description' => 'Mengawasi seluruh operasional, master data, transaksi global, dan log audit.'
        ]);

        $restaurantRole = Role::create([
            'name' => 'RESTAURANT',
            'display_name' => 'Staf Pengadaan Restoran',
            'description' => 'Membuat PO pengadaan bahan baku, menerima barang (GR), dan mencatat pembayaran.'
        ]);

        // 2. Users
        $adminUser = User::create([
            'role_id' => $adminRole->id,
            'name' => 'Budi Santoso (Admin MPPL)',
            'email' => 'admin@supplyflow.test',
            'password' => Hash::make('password'),
            'phone_number' => '081234567890',
            'is_active' => true,
        ]);

        $resto1User = User::create([
            'role_id' => $restaurantRole->id,
            'name' => 'Purchasing RM Padang Sederhana',
            'email' => 'resto1@sederhana.test',
            'password' => Hash::make('password'),
            'phone_number' => '081399887766',
            'is_active' => true,
        ]);

        $resto2User = User::create([
            'role_id' => $restaurantRole->id,
            'name' => 'Chef Head Bistro Garden',
            'email' => 'resto2@bistrogarden.test',
            'password' => Hash::make('password'),
            'phone_number' => '081711223344',
            'is_active' => true,
        ]);

        // 3. Profiles
        $supplier = Supplier::create([
            'user_id' => null,
            'name' => 'PT Wiragati Utama',
            'code' => 'SUP-WGU',
            'address' => 'Pasar Induk Kramat Jati Blok C No. 12-14',
            'city' => 'Jakarta Timur',
            'phone_number' => '021-87654321',
            'contact_person' => 'Ibu Ratna Wiragati',
            'bank_name' => 'Bank Central Asia (BCA)',
            'bank_account_number' => '8830192831',
            'bank_account_holder' => 'PT Wiragati Utama',
            'is_active' => true,
        ]);

        $resto1 = Restaurant::create([
            'user_id' => $resto1User->id,
            'name' => 'Restoran Padang Sederhana Sabang',
            'code' => 'RST-SDH',
            'address' => 'Jl. H. Agus Salim No. 45, Kebon Sirih',
            'city' => 'Jakarta Pusat',
            'phone_number' => '021-31908877',
            'contact_person' => 'Pak Hendra (Manager Dapur)',
            'is_active' => true,
        ]);

        $resto2 = Restaurant::create([
            'user_id' => $resto2User->id,
            'name' => 'Bistro Garden Senopati',
            'code' => 'RST-BGC',
            'address' => 'Jl. Senopati No. 88, Selong, Kebayoran Baru',
            'city' => 'Jakarta Selatan',
            'phone_number' => '021-7209911',
            'contact_person' => 'Chef Andre Prasetya',
            'is_active' => true,
        ]);

        // 4. Categories for Fresh Produce & Food Service
        $categoriesData = [
            [
                'name' => 'Buah-buahan Segar',
                'slug' => 'buah-buahan-segar',
                'description' => 'Komoditas aneka buah segar lokal dan impor berkualitas.',
                'icon' => 'Apple'
            ],
            [
                'name' => 'Sayuran Daun & Hijau',
                'slug' => 'sayuran-daun-hijau',
                'description' => 'Sayuran daun segar panen harian untuk olahan dapur restoran.',
                'icon' => 'Leaf'
            ],
            [
                'name' => 'Sayuran Umbi & Bawang',
                'slug' => 'sayuran-umbi-bawang',
                'description' => 'Aneka bawang kupas, bombay, kentang, dan sayuran umbi tahan simpan.',
                'icon' => 'Layers'
            ],
            [
                'name' => 'Cabe, Tomat & Bumbu Rempah',
                'slug' => 'cabe-tomat-bumbu-rempah',
                'description' => 'Cabe rawit, keriting, tomat merah, tomat cherry, dan rempah bumbu rimpang.',
                'icon' => 'Flame'
            ],
            [
                'name' => 'Jamur & Sayuran Spesial',
                'slug' => 'jamur-sayuran-spesial',
                'description' => 'Jamur shitake, shimeji, labu, dan sayuran spesialisasi kuliner.',
                'icon' => 'Sparkles'
            ],
            [
                'name' => 'Protein & Daging Segar',
                'slug' => 'protein-daging-segar',
                'description' => 'Daging ayam filet, sapi, telur, tahu, tempe, dan olahan protein.',
                'icon' => 'Beef'
            ],
            [
                'name' => 'Bahan Pokok & Bumbu Dapur',
                'slug' => 'bahan-pokok-bumbu-dapur',
                'description' => 'Beras, minyak goreng, tepung, saus, kecap, dan kemasan dapur.',
                'icon' => 'Package'
            ],
        ];

        $categoriesMap = [];
        foreach ($categoriesData as $c) {
            $cat = Category::create($c);
            $categoriesMap[$c['slug']] = $cat;
        }

        // 5. Read parsed products from Price List Buah Sayur Mei 2025.xlsx
        $jsonPath = __DIR__ . '/parsed_products.json';
        if (!file_exists($jsonPath)) {
            $jsonPath = base_path('../parsed_products.json');
        }

        $rawProducts = file_exists($jsonPath) ? json_decode(file_get_contents($jsonPath), true) : [];

        $skuCounter = 1;
        foreach ($rawProducts as $raw) {
            $name = trim($raw['name']);
            $unit = trim($raw['unit']);
            $price = (float)$raw['price'];

            // Determine category
            $catSlug = 'bahan-pokok-bumbu-dapur';
            $perishability = 'low';

            if (preg_match('/(alpukat|buah naga|jeruk|lemon|mangga|nanas|pisang|semangka|melon|apel|pear|anggur|pepaya|stroberi|kedondong)/i', $name)) {
                $catSlug = 'buah-buahan-segar';
                $perishability = 'high';
            } elseif (preg_match('/(cabe|rawit|tomat|paprika|jahe|kunyit|lengkuas|kencur|sereh|pala|kayu manis|kemiri|ketumbar|lada|merica|bumbu halus|terasi)/i', $name)) {
                $catSlug = 'cabe-tomat-bumbu-rempah';
                $perishability = 'medium';
            } elseif (preg_match('/(bawang|bombay|kentang|singkong|ubi|lobak|radish|wortel)/i', $name)) {
                $catSlug = 'sayuran-umbi-bawang';
                $perishability = 'medium';
            } elseif (preg_match('/(shimeji|simeji|shitake|jamur|labu|sayur asem)/i', $name)) {
                $catSlug = 'jamur-sayuran-spesial';
                $perishability = 'high';
            } elseif (preg_match('/(bayam|kangkung|brokoli|buncis|caisim|jagung|kol|selada|pakcoy|asparagus|daun|oyong|terong|pare|sawi|tauge|horenzo|romaine|parsley|seledri|timun|kyuri|lettucce|mesclun)/i', $name)) {
                $catSlug = 'sayuran-daun-hijau';
                $perishability = 'high';
            } elseif (preg_match('/(ayam|sapi|dada|paha|sayap|ati|ampela|hati|tetelan|udang|tongkol|baso|lap ciong|beef|telor|telur|tahu|tempe)/i', $name)) {
                $catSlug = 'protein-daging-segar';
                $perishability = in_array(strtolower($unit), ['kg', 'pcs']) ? 'high' : 'medium';
            }

            $category = $categoriesMap[$catSlug];

            // Create Master Product
            $product = Product::create([
                'category_id' => $category->id,
                'name' => $name,
                'default_unit' => $unit,
                'perishability' => $perishability,
                'description' => "Komoditas {$name} dari supplier segar, satuan standar {$unit}.",
                'is_active' => true,
            ]);

            // Realistic fresh produce stock allocation
            // Fast-moving produce has good stock buffer, some items have low stock to test alerts
            $sku = sprintf('WGU-%03d', $skuCounter++);
            $physicalStock = 60.0;
            $minimumStock = 10.0;

            if ($skuCounter % 15 === 0) {
                // A few low stock items for dashboard testing
                $physicalStock = 4.0;
                $minimumStock = 10.0;
            } elseif ($skuCounter % 28 === 0) {
                // An out of stock item for testing
                $physicalStock = 0.0;
                $minimumStock = 5.0;
            } elseif (in_array(strtolower($name), ['tomat merah', 'cabe rawit merah', 'bawang merah kupas', 'bawang putih kupas', 'telor ayam negeri'])) {
                $physicalStock = 150.0;
                $minimumStock = 20.0;
            }

            $supplierProduct = SupplierProduct::create([
                'supplier_id' => $supplier->id,
                'product_id' => $product->id,
                'sku' => $sku,
                'unit_price' => $price,
                'unit' => $unit,
                'stock_unit' => $unit,
                'physical_stock' => $physicalStock,
                'reserved_stock' => 0.0,
                'minimum_stock' => $minimumStock,
                'perishability' => $perishability,
                'is_active' => true,
                'description' => "Pasokan harian {$name} dari gudang WIRAGATI UTAMA.",
            ]);

            // Initial Inventory Log
            if ($physicalStock > 0) {
                InventoryLog::create([
                    'supplier_product_id' => $supplierProduct->id,
                    'transaction_type' => 'RESTOCK',
                    'quantity_change' => $physicalStock,
                    'physical_stock_before' => 0.0,
                    'physical_stock_after' => $physicalStock,
                    'reserved_stock_before' => 0.0,
                    'reserved_stock_after' => 0.0,
                    'reference_number' => 'INIT-STOCK-202505',
                    'notes' => 'Saldo awal stok gudang berdasarkan Price List Mei 2025.',
                    'created_by' => $adminUser->id,
                ]);
            }
        }

        // 6. Demonstration Purchase Order: RM Padang Sederhana orders Fresh Produce from WIRAGATI UTAMA
        // Get key fresh produce items for RM Padang (Cabe Rawit, Bawang Merah, Tomat, Daging Ayam, Beras)
        $cabe = SupplierProduct::whereHas('product', fn($q) => $q->where('name', 'LIKE', '%Cabe Rawit Merah%'))->first();
        $bawang = SupplierProduct::whereHas('product', fn($q) => $q->where('name', 'LIKE', '%Bawang Merah Kupas%'))->first();
        $tomat = SupplierProduct::whereHas('product', fn($q) => $q->where('name', 'LIKE', '%Tomat Merah%'))->first();
        $ayam = SupplierProduct::whereHas('product', fn($q) => $q->where('name', 'LIKE', '%Ayam Dada Filet%'))->first();

        if ($cabe && $bawang && $tomat && $ayam) {
            $poItemsData = [
                ['sp' => $cabe, 'qty' => 10.0],
                ['sp' => $bawang, 'qty' => 15.0],
                ['sp' => $tomat, 'qty' => 20.0],
                ['sp' => $ayam, 'qty' => 25.0],
            ];

            $subtotal = 0;
            foreach ($poItemsData as $item) {
                $subtotal += ($item['sp']->unit_price * $item['qty']);
            }

            $demoPO = PurchaseOrder::create([
                'po_number' => 'PO/20261007/0001',
                'restaurant_id' => $resto1->id,
                'supplier_id' => $supplier->id,
                'order_date' => now()->toDateString(),
                'expected_delivery_date' => now()->addDay()->toDateString(),
                'status' => 'SUBMITTED',
                'subtotal_amount' => $subtotal,
                'tax_amount' => 0,
                'shipping_cost' => 0,
                'total_amount' => $subtotal,
                'notes' => 'Pengadaan rutin bahan baku dapur pagi. Mohon kirim buah & sayur kondisi segar prima.',
            ]);

            foreach ($poItemsData as $item) {
                PurchaseOrderItem::create([
                    'purchase_order_id' => $demoPO->id,
                    'supplier_product_id' => $item['sp']->id,
                    'item_name_snapshot' => $item['sp']->product->name,
                    'unit_price_at_order' => $item['sp']->unit_price,
                    'unit' => $item['sp']->unit,
                    'ordered_quantity' => $item['qty'],
                    'confirmed_quantity' => null,
                    'subtotal_price' => $item['sp']->unit_price * $item['qty'],
                    'item_notes' => 'Sortir kualitas terbaik grade restoran',
                ]);
            }
        }

        // Activity log for initial seed
        ActivityLog::create([
            'user_id' => $adminUser->id,
            'action' => 'SEED_DATABASE',
            'subject_type' => 'System',
            'subject_id' => 1,
            'old_values' => null,
            'new_values' => ['message' => 'Initial database seeded from Price List Buah Sayur Mei 2025.xlsx'],
            'ip_address' => '127.0.0.1',
            'user_agent' => 'Seeder Script',
        ]);
    }
}

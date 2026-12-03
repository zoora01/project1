<?php
$data = json_decode(file_get_contents(__DIR__ . '/parsed_products.json'), true);

$categorized = [];
foreach ($data as $item) {
    $name = $item['name'];
    $lower = strtolower($name);

    if (preg_match('/(alpukat|buah naga|jeruk|lemon|mangga|nanas|pisang|semangka|melon|apel|pear|anggur|pepaya|strawberry|kiwi|kelengkeng)/i', $name)) {
        $cat = 'Buah-buahan';
    } elseif (preg_match('/(cabe|rawit|jahe|kunyit|lengkuas|kencur|sereh|pala|kayu manis|kemiri|ketumbar|lada|merica)/i', $name)) {
        $cat = 'Cabe & Rempah';
    } elseif (preg_match('/(bawang|bombay|kentang|singkong|ubi|lobak)/i', $name)) {
        $cat = 'Bawang & Sayuran Umbi';
    } elseif (preg_match('/(bayam|kangkung|brokoli|buncis|caisim|jagung|kol|labu|selada|tomat|wortel|pakcoy|asparagus|daun|oyong|terong|buncis|pare|sawi|tauge|jamur|horenzo|romaine|parsley|seledri)/i', $name)) {
        $cat = 'Sayuran Segar & Daun';
    } else {
        $cat = 'Bahan & Perlengkapan Dapur Restoran';
    }

    $categorized[$cat][] = $item;
}

foreach ($categorized as $c => $items) {
    echo "$c: " . count($items) . " items\n";
}

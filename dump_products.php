<?php
$data = json_decode(file_get_contents(__DIR__ . '/parsed_products.json'), true);
foreach ($data as $i => $item) {
    echo sprintf("[%03d] %-40s | %-6s | Rp %s\n", $i+1, $item['name'], $item['unit'], number_format($item['price'], 0, ',', '.'));
}

<?php
$zip = new ZipArchive();
$filename = __DIR__ . '/Price List Buah Sayur Mei 2025.xlsx';
$zip->open($filename);

$sharedStrings = [];
$sharedStringsXml = $zip->getFromName('xl/sharedStrings.xml');
if ($sharedStringsXml) {
    $xml = simplexml_load_string($sharedStringsXml);
    foreach ($xml->si as $si) {
        if (isset($si->t)) {
            $sharedStrings[] = (string)$si->t;
        } elseif (isset($si->r)) {
            $text = '';
            foreach ($si->r as $r) {
                $text .= (string)$r->t;
            }
            $sharedStrings[] = $text;
        } else {
            $sharedStrings[] = '';
        }
    }
}

$sheet1Xml = $zip->getFromName('xl/worksheets/sheet1.xml');
$products = [];
$units = [];

if ($sheet1Xml) {
    $sheet = simplexml_load_string($sheet1Xml);
    foreach ($sheet->sheetData->row as $r) {
        $rowNum = (int)$r['r'];
        if ($rowNum < 5) continue; // skip headers
        $row = [];
        foreach ($r->c as $c) {
            $cellRef = (string)$c['r'];
            $type = (string)$c['t'];
            $val = isset($c->v) ? (string)$c->v : '';
            if ($type === 's' && isset($sharedStrings[(int)$val])) {
                $val = $sharedStrings[(int)$val];
            }
            preg_match('/^([A-Z]+)/', $cellRef, $matches);
            $col = $matches[1] ?? $cellRef;
            $row[$col] = $val;
        }
        $name = trim($row['A'] ?? '');
        $unit = trim($row['B'] ?? '');
        $price = trim($row['C'] ?? '');
        if ($name !== '') {
            $products[] = [
                'name' => $name,
                'unit' => $unit,
                'price' => (float)$price
            ];
            $units[$unit] = ($units[$unit] ?? 0) + 1;
        }
    }
}
$zip->close();

echo "Total Products parsed: " . count($products) . "\n";
echo "Units breakdown:\n";
print_r($units);

file_put_contents(__DIR__ . '/parsed_products.json', json_encode($products, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
echo "Saved to parsed_products.json\n";

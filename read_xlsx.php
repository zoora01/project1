<?php
$zip = new ZipArchive();
$filename = __DIR__ . '/Price List Buah Sayur Mei 2025.xlsx';

if ($zip->open($filename) !== true) {
    die("Cannot open xlsx file: $filename\n");
}

// 1. Read shared strings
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
echo "Total shared strings: " . count($sharedStrings) . "\n";

// 2. Read workbook sheets
$workbookXml = $zip->getFromName('xl/workbook.xml');
if ($workbookXml) {
    $wb = simplexml_load_string($workbookXml);
    echo "Sheets:\n";
    foreach ($wb->sheets->sheet as $s) {
        echo " - " . (string)$s['name'] . " (id: " . (string)$s['sheetId'] . ")\n";
    }
}

// 3. Read sheet1
$sheet1Xml = $zip->getFromName('xl/worksheets/sheet1.xml');
if ($sheet1Xml) {
    $sheet = simplexml_load_string($sheet1Xml);
    $rows = [];
    foreach ($sheet->sheetData->row as $r) {
        $rowNum = (int)$r['r'];
        $row = [];
        foreach ($r->c as $c) {
            $cellRef = (string)$c['r'];
            $type = (string)$c['t'];
            $val = isset($c->v) ? (string)$c->v : '';
            if ($type === 's' && isset($sharedStrings[(int)$val])) {
                $val = $sharedStrings[(int)$val];
            }
            // parse col letter from cellRef (e.g. A1 -> A, B12 -> B)
            preg_match('/^([A-Z]+)/', $cellRef, $matches);
            $col = $matches[1] ?? $cellRef;
            $row[$col] = $val;
        }
        $rows[$rowNum] = $row;
    }
    
    echo "\nSample rows (first 25):\n";
    $count = 0;
    foreach ($rows as $rNum => $rData) {
        echo "Row $rNum: " . json_encode($rData, JSON_UNESCAPED_UNICODE) . "\n";
        $count++;
        if ($count > 30) break;
    }

    echo "\nTotal rows: " . count($rows) . "\n";
}

$zip->close();

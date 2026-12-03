<?php

namespace App\Services;

use App\Models\PurchaseOrder;
use Dompdf\Dompdf;
use Dompdf\Options;
use Illuminate\Support\Collection;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;

class ExportService
{
    /**
     * Sanitize cell value to prevent Formula Injection (CSV / Excel Injection).
     * Any string starting with =, +, -, or @ is prefixed with a single quote.
     */
    public static function sanitizeCellValue(mixed $value): mixed
    {
        if (!is_string($value)) {
            return $value;
        }

        if (preg_match('/^[=\+\-@]/', $value)) {
            return "'" . $value;
        }

        return $value;
    }

    /**
     * Clean and generate a safe filename (no path traversal, no private characters).
     */
    public static function sanitizeFilename(string $filename): string
    {
        // Strip null bytes and directory separators
        $filename = str_replace(["\0", '\\', '/'], '_', $filename);
        // Remove dot traversal (..)
        $filename = preg_replace('/\.\.+/', '_', $filename);
        $clean = preg_replace('/[^a-zA-Z0-9_\-\.]/', '_', $filename);
        return trim($clean, '._');
    }

    /**
     * Generate PDF for a Purchase Order.
     */
    public function generatePurchaseOrderPdf(PurchaseOrder $order): string
    {
        // Eager load relations if not already loaded
        $order->loadMissing([
            'restaurant',
            'supplier',
            'items.supplierProduct.product',
            'confirmation.confirmedByUser',
        ]);

        $html = view('exports.po_pdf', ['po' => $order])->render();

        $options = new Options();
        $options->set('isHtml5ParserEnabled', true);
        $options->set('isRemoteEnabled', false);
        $options->set('defaultFont', 'DejaVu Sans');

        $dompdf = new Dompdf($options);
        $dompdf->setPaper('A4', 'portrait');
        $dompdf->loadHtml($html);
        $dompdf->render();

        return (string)$dompdf->output();
    }

    /**
     * Generate Excel for a single Purchase Order.
     */
    public function generatePurchaseOrderExcel(PurchaseOrder $order): string
    {
        $order->loadMissing([
            'restaurant',
            'supplier',
            'items.supplierProduct.product',
            'confirmation.confirmedByUser',
        ]);

        $spreadsheet = new Spreadsheet();
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle('Purchase Order');

        // Document Title
        $sheet->mergeCells('A1:F1');
        $sheet->setCellValue('A1', 'PURCHASE ORDER');
        $sheet->getStyle('A1')->getFont()->setSize(16)->setBold(true)->getColor()->setRGB('1A1A2E');
        $sheet->getStyle('A1')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_LEFT);

        $companyName = $order->supplier?->name ?? \App\Models\Supplier::orderBy('id')->first()?->name ?? 'PT Wiragati Utama';
        $sheet->setCellValue('A2', self::sanitizeCellValue($companyName) . ' — SupplyFlow');
        $sheet->getStyle('A2')->getFont()->setSize(9)->setItalic(true)->getColor()->setRGB('6B7280');

        // Order Meta
        $sheet->setCellValue('A4', 'Nomor PO:');
        $sheet->setCellValue('B4', self::sanitizeCellValue($order->po_number));
        $sheet->setCellValue('A5', 'Status:');
        $sheet->setCellValue('B5', self::sanitizeCellValue($order->status));
        $sheet->setCellValue('A6', 'Tanggal Order:');
        $sheet->setCellValue('B6', $order->order_date ? $order->order_date->format('d/m/Y') : '-');
        $sheet->setCellValue('A7', 'Target Pengiriman:');
        $sheet->setCellValue('B7', $order->expected_delivery_date ? $order->expected_delivery_date->format('d/m/Y') : '-');

        $sheet->getStyle('A4:A7')->getFont()->setBold(true);

        // Restaurant & Supplier Box
        $sheet->setCellValue('D4', 'Pemesan (Restoran):');
        $sheet->setCellValue('E4', self::sanitizeCellValue($order->restaurant?->name ?? '-'));
        $sheet->setCellValue('D5', 'Kontak Restoran:');
        $sheet->setCellValue('E5', self::sanitizeCellValue($order->restaurant?->contact_person ?? '-'));
        $sheet->setCellValue('D6', 'Supplier:');
        $sheet->setCellValue('E6', self::sanitizeCellValue($order->supplier?->name ?? '-'));
        $sheet->setCellValue('D7', 'Kontak Supplier:');
        $sheet->setCellValue('E7', self::sanitizeCellValue($order->supplier?->contact_person ?? '-'));

        $sheet->getStyle('D4:D7')->getFont()->setBold(true);

        // Items Table Header (Row 9)
        $headers = ['No.', 'Nama Barang', 'Jumlah (Qty)', 'Satuan', 'Harga Satuan (Rp)', 'Subtotal (Rp)'];
        $cols = ['A', 'B', 'C', 'D', 'E', 'F'];
        foreach ($headers as $idx => $header) {
            $col = $cols[$idx];
            $sheet->setCellValue("{$col}9", $header);
        }

        $headerStyle = [
            'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF'], 'size' => 10],
            'fill' => [
                'fillType' => Fill::FILL_SOLID,
                'startColor' => ['rgb' => '1A1A2E'],
            ],
            'alignment' => [
                'vertical' => Alignment::VERTICAL_CENTER,
            ],
        ];
        $sheet->getStyle('A9:F9')->applyFromArray($headerStyle);
        $sheet->getStyle('A9')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
        $sheet->getStyle('C9')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);
        $sheet->getStyle('D9')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
        $sheet->getStyle('E9:F9')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);
        $sheet->getRowDimension(9)->setRowHeight(24);

        // Items Rows
        $currentRow = 10;
        foreach ($order->items as $i => $item) {
            $sheet->setCellValue("A{$currentRow}", $i + 1);
            $sheet->setCellValue("B{$currentRow}", self::sanitizeCellValue($item->item_name_snapshot));
            $sheet->setCellValue("C{$currentRow}", (float)$item->ordered_quantity);
            $sheet->setCellValue("D{$currentRow}", self::sanitizeCellValue($item->unit));
            $sheet->setCellValue("E{$currentRow}", (float)$item->unit_price_at_order);
            $sheet->setCellValue("F{$currentRow}", (float)$item->subtotal_price);

            $sheet->getStyle("A{$currentRow}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            $sheet->getStyle("C{$currentRow}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);
            $sheet->getStyle("D{$currentRow}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            $sheet->getStyle("E{$currentRow}:F{$currentRow}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);

            $sheet->getStyle("C{$currentRow}")->getNumberFormat()->setFormatCode('#,##0.00');
            $sheet->getStyle("E{$currentRow}:F{$currentRow}")->getNumberFormat()->setFormatCode('#,##0');

            if ($i % 2 === 1) {
                $sheet->getStyle("A{$currentRow}:F{$currentRow}")->getFill()
                    ->setFillType(Fill::FILL_SOLID)
                    ->getStartColor()->setRGB('F9FAFB');
            }

            $currentRow++;
        }

        // Border items table
        $borderStyle = [
            'borders' => [
                'allBorders' => [
                    'borderStyle' => Border::BORDER_THIN,
                    'color' => ['rgb' => 'E5E7EB'],
                ],
            ],
        ];
        $sheet->getStyle("A9:F" . ($currentRow - 1))->applyFromArray($borderStyle);

        // Summary Totals
        $summaryStart = $currentRow + 1;
        $sheet->setCellValue("E{$summaryStart}", 'Subtotal:');
        $sheet->setCellValue("F{$summaryStart}", (float)$order->subtotal_amount);

        $sheet->setCellValue("E" . ($summaryStart + 1), 'Pajak:');
        $sheet->setCellValue("F" . ($summaryStart + 1), (float)$order->tax_amount);

        $sheet->setCellValue("E" . ($summaryStart + 2), 'Ongkos Kirim:');
        $sheet->setCellValue("F" . ($summaryStart + 2), (float)$order->shipping_cost);

        $sheet->setCellValue("E" . ($summaryStart + 3), 'TOTAL:');
        $sheet->setCellValue("F" . ($summaryStart + 3), (float)$order->total_amount);

        $sheet->getStyle("E{$summaryStart}:E" . ($summaryStart + 3))->getFont()->setBold(true);
        $sheet->getStyle("E{$summaryStart}:E" . ($summaryStart + 3))->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);
        $sheet->getStyle("F{$summaryStart}:F" . ($summaryStart + 3))->getNumberFormat()->setFormatCode('#,##0');
        $sheet->getStyle("F{$summaryStart}:F" . ($summaryStart + 3))->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);

        // Highlight Grand Total
        $grandTotalStyle = [
            'font' => ['bold' => true, 'size' => 11, 'color' => ['rgb' => '1A1A2E']],
            'fill' => [
                'fillType' => Fill::FILL_SOLID,
                'startColor' => ['rgb' => 'E0E7FF'],
            ],
        ];
        $sheet->getStyle("E" . ($summaryStart + 3) . ":F" . ($summaryStart + 3))->applyFromArray($grandTotalStyle);

        // Notes if any
        if ($order->notes) {
            $notesRow = $summaryStart + 5;
            $sheet->setCellValue("A{$notesRow}", 'Catatan:');
            $sheet->setCellValue("B{$notesRow}", self::sanitizeCellValue($order->notes));
            $sheet->getStyle("A{$notesRow}")->getFont()->setBold(true);
        }

        // Auto-fit column widths
        foreach (range('A', 'F') as $col) {
            $sheet->getColumnDimension($col)->setAutoSize(true);
        }

        return $this->outputSpreadsheet($spreadsheet);
    }

    /**
     * Generate Excel for Orders Report (Supports all applied filters).
     */
    public function generateOrdersReportExcel(Collection|array $orders, array $filterMeta = []): string
    {
        $spreadsheet = new Spreadsheet();
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle('Laporan Pesanan');

        // Header Title
        $sheet->mergeCells('A1:L1');
        $sheet->setCellValue('A1', 'SUPPLYFLOW - LAPORAN PESANAN (PURCHASE ORDERS)');
        $sheet->getStyle('A1')->getFont()->setSize(14)->setBold(true)->getColor()->setRGB('1A1A2E');

        // Meta info
        $periodText = 'Periode: ' . ($filterMeta['start_date'] ?? 'Semua') . ' s/d ' . ($filterMeta['end_date'] ?? 'Semua');
        if (!empty($filterMeta['status'])) {
            $periodText .= ' | Status: ' . $filterMeta['status'];
        }
        $sheet->setCellValue('A2', $periodText);
        $sheet->getStyle('A2')->getFont()->setSize(9)->setItalic(true)->getColor()->setRGB('4B5563');

        $sheet->setCellValue('A3', 'Diekspor pada: ' . date('d/m/Y H:i') . ' WIB');
        $sheet->getStyle('A3')->getFont()->setSize(8)->getColor()->setRGB('9CA3AF');

        // Columns definition
        $columns = [
            'No.',
            'Nomor PO',
            'Tanggal Order',
            'Restoran',
            'Supplier',
            'Status PO',
            'Target Kirim',
            'Jml Item',
            'Subtotal (Rp)',
            'Pajak (Rp)',
            'Ongkir (Rp)',
            'Total (Rp)',
        ];

        $colLetters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'];
        foreach ($columns as $idx => $title) {
            $sheet->setCellValue("{$colLetters[$idx]}5", $title);
        }

        $headerStyle = [
            'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF'], 'size' => 9],
            'fill' => [
                'fillType' => Fill::FILL_SOLID,
                'startColor' => ['rgb' => '1E3A8A'],
            ],
            'alignment' => [
                'vertical' => Alignment::VERTICAL_CENTER,
            ],
        ];
        $sheet->getStyle('A5:L5')->applyFromArray($headerStyle);
        $sheet->getRowDimension(5)->setRowHeight(22);

        // Alignments for header
        $sheet->getStyle('A5')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
        $sheet->getStyle('B5:E5')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_LEFT);
        $sheet->getStyle('F5:G5')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
        $sheet->getStyle('H5:L5')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);

        $row = 6;
        $totalSubtotal = 0;
        $totalTax = 0;
        $totalShipping = 0;
        $totalGrand = 0;

        foreach ($orders as $i => $po) {
            $itemsCount = $po->items ? $po->items->count() : 0;
            $subtotal = (float)$po->subtotal_amount;
            $tax = (float)$po->tax_amount;
            $shipping = (float)$po->shipping_cost;
            $total = (float)$po->total_amount;

            $totalSubtotal += $subtotal;
            $totalTax += $tax;
            $totalShipping += $shipping;
            $totalGrand += $total;

            $sheet->setCellValue("A{$row}", $i + 1);
            $sheet->setCellValue("B{$row}", self::sanitizeCellValue($po->po_number));
            $sheet->setCellValue("C{$row}", $po->order_date ? $po->order_date->format('d/m/Y') : '-');
            $sheet->setCellValue("D{$row}", self::sanitizeCellValue($po->restaurant?->name ?? '-'));
            $sheet->setCellValue("E{$row}", self::sanitizeCellValue($po->supplier?->name ?? '-'));
            $sheet->setCellValue("F{$row}", self::sanitizeCellValue($po->status));
            $sheet->setCellValue("G{$row}", $po->expected_delivery_date ? $po->expected_delivery_date->format('d/m/Y') : '-');
            $sheet->setCellValue("H{$row}", $itemsCount);
            $sheet->setCellValue("I{$row}", $subtotal);
            $sheet->setCellValue("J{$row}", $tax);
            $sheet->setCellValue("K{$row}", $shipping);
            $sheet->setCellValue("L{$row}", $total);

            $sheet->getStyle("A{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            $sheet->getStyle("C{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            $sheet->getStyle("F{$row}:G{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            $sheet->getStyle("H{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);
            $sheet->getStyle("I{$row}:L{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);

            $sheet->getStyle("I{$row}:L{$row}")->getNumberFormat()->setFormatCode('#,##0');

            if ($i % 2 === 1) {
                $sheet->getStyle("A{$row}:L{$row}")->getFill()
                    ->setFillType(Fill::FILL_SOLID)
                    ->getStartColor()->setRGB('F9FAFB');
            }

            $row++;
        }

        // Summary Total Row
        $sheet->mergeCells("A{$row}:G{$row}");
        $sheet->setCellValue("A{$row}", 'TOTAL');
        $sheet->setCellValue("I{$row}", $totalSubtotal);
        $sheet->setCellValue("J{$row}", $totalTax);
        $sheet->setCellValue("K{$row}", $totalShipping);
        $sheet->setCellValue("L{$row}", $totalGrand);

        $sheet->getStyle("A{$row}:L{$row}")->getFont()->setBold(true);
        $sheet->getStyle("A{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);
        $sheet->getStyle("I{$row}:L{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);
        $sheet->getStyle("I{$row}:L{$row}")->getNumberFormat()->setFormatCode('#,##0');
        $sheet->getStyle("A{$row}:L{$row}")->getFill()
            ->setFillType(Fill::FILL_SOLID)
            ->getStartColor()->setRGB('E0E7FF');

        // Thin borders on data table
        $sheet->getStyle("A5:L{$row}")->applyFromArray([
            'borders' => [
                'allBorders' => [
                    'borderStyle' => Border::BORDER_THIN,
                    'color' => ['rgb' => 'D1D5DB'],
                ],
            ],
        ]);

        foreach ($colLetters as $col) {
            $sheet->getColumnDimension($col)->setAutoSize(true);
        }

        return $this->outputSpreadsheet($spreadsheet);
    }

    /**
     * Generate Excel for Payments Report (Supports all applied filters).
     */
    public function generatePaymentsReportExcel(Collection|array $payments, array $filterMeta = []): string
    {
        $spreadsheet = new Spreadsheet();
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle('Laporan Pembayaran');

        // Title
        $sheet->mergeCells('A1:K1');
        $sheet->setCellValue('A1', 'SUPPLYFLOW - LAPORAN PEMBAYARAN (PAYMENT TRANSACTIONS)');
        $sheet->getStyle('A1')->getFont()->setSize(14)->setBold(true)->getColor()->setRGB('1A1A2E');

        // Meta info
        $periodText = 'Periode: ' . ($filterMeta['start_date'] ?? 'Semua') . ' s/d ' . ($filterMeta['end_date'] ?? 'Semua');
        if (!empty($filterMeta['status'])) {
            $periodText .= ' | Status: ' . $filterMeta['status'];
        }
        $sheet->setCellValue('A2', $periodText);
        $sheet->getStyle('A2')->getFont()->setSize(9)->setItalic(true)->getColor()->setRGB('4B5563');

        $sheet->setCellValue('A3', 'Diekspor pada: ' . date('d/m/Y H:i') . ' WIB');
        $sheet->getStyle('A3')->getFont()->setSize(8)->getColor()->setRGB('9CA3AF');

        // Columns
        $columns = [
            'No.',
            'Nomor Pembayaran',
            'Nomor PO',
            'Tanggal Bayar',
            'Restoran',
            'Supplier',
            'Metode Pembayaran',
            'Jumlah Bayar (Rp)',
            'Status Verifikasi',
            'Diverifikasi Oleh',
            'Catatan',
        ];

        $colLetters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'];
        foreach ($columns as $idx => $title) {
            $sheet->setCellValue("{$colLetters[$idx]}5", $title);
        }

        $headerStyle = [
            'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF'], 'size' => 9],
            'fill' => [
                'fillType' => Fill::FILL_SOLID,
                'startColor' => ['rgb' => '065F46'], // Dark emerald
            ],
            'alignment' => [
                'vertical' => Alignment::VERTICAL_CENTER,
            ],
        ];
        $sheet->getStyle('A5:K5')->applyFromArray($headerStyle);
        $sheet->getRowDimension(5)->setRowHeight(22);

        $sheet->getStyle('A5')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
        $sheet->getStyle('D5')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
        $sheet->getStyle('H5')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);
        $sheet->getStyle('I5')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);

        $row = 6;
        $totalPaid = 0;

        foreach ($payments as $i => $payment) {
            $amount = (float)$payment->amount_paid;
            $totalPaid += $amount;

            $sheet->setCellValue("A{$row}", $i + 1);
            $sheet->setCellValue("B{$row}", self::sanitizeCellValue($payment->payment_number));
            $sheet->setCellValue("C{$row}", self::sanitizeCellValue($payment->purchaseOrder?->po_number ?? '-'));
            $sheet->setCellValue("D{$row}", $payment->payment_date ? $payment->payment_date->format('d/m/Y') : '-');
            $sheet->setCellValue("E{$row}", self::sanitizeCellValue($payment->purchaseOrder?->restaurant?->name ?? '-'));
            $sheet->setCellValue("F{$row}", self::sanitizeCellValue($payment->purchaseOrder?->supplier?->name ?? '-'));
            $sheet->setCellValue("G{$row}", self::sanitizeCellValue($payment->payment_method));
            $sheet->setCellValue("H{$row}", $amount);
            $sheet->setCellValue("I{$row}", self::sanitizeCellValue($payment->status));
            $sheet->setCellValue("J{$row}", self::sanitizeCellValue($payment->verifiedByUser?->name ?? '-'));
            $sheet->setCellValue("K{$row}", self::sanitizeCellValue($payment->notes ?? '-'));

            $sheet->getStyle("A{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            $sheet->getStyle("D{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            $sheet->getStyle("H{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);
            $sheet->getStyle("H{$row}")->getNumberFormat()->setFormatCode('#,##0');
            $sheet->getStyle("I{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);

            if ($i % 2 === 1) {
                $sheet->getStyle("A{$row}:K{$row}")->getFill()
                    ->setFillType(Fill::FILL_SOLID)
                    ->getStartColor()->setRGB('F9FAFB');
            }

            $row++;
        }

        // Total Row
        $sheet->mergeCells("A{$row}:G{$row}");
        $sheet->setCellValue("A{$row}", 'TOTAL PEMBAYARAN');
        $sheet->setCellValue("H{$row}", $totalPaid);

        $sheet->getStyle("A{$row}:K{$row}")->getFont()->setBold(true);
        $sheet->getStyle("A{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);
        $sheet->getStyle("H{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);
        $sheet->getStyle("H{$row}")->getNumberFormat()->setFormatCode('#,##0');
        $sheet->getStyle("A{$row}:K{$row}")->getFill()
            ->setFillType(Fill::FILL_SOLID)
            ->getStartColor()->setRGB('D1FAE5');

        $sheet->getStyle("A5:K{$row}")->applyFromArray([
            'borders' => [
                'allBorders' => [
                    'borderStyle' => Border::BORDER_THIN,
                    'color' => ['rgb' => 'D1D5DB'],
                ],
            ],
        ]);

        foreach ($colLetters as $col) {
            $sheet->getColumnDimension($col)->setAutoSize(true);
        }

        return $this->outputSpreadsheet($spreadsheet);
    }

    /**
     * Helper to write Spreadsheet to binary string.
     */
    protected function outputSpreadsheet(Spreadsheet $spreadsheet): string
    {
        $writer = new Xlsx($spreadsheet);
        $tempPath = tempnam(sys_get_temp_dir(), 'sf_export_');
        $writer->save($tempPath);
        $content = file_get_contents($tempPath);
        @unlink($tempPath);

        return $content !== false ? $content : '';
    }
}

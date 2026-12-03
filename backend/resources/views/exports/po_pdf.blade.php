<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8" />
<style>
@page { size: A4 portrait; margin: 0; }
* { margin: 0; padding: 0; box-sizing: border-box; }
body { font-family: DejaVu Sans, Arial, sans-serif; font-size: 9pt; color: #1a1a2e; background: #fff; }
.page { padding: 28px 32px; }
.header { display: table; width: 100%; border-bottom: 2.5px solid #1a1a2e; padding-bottom: 14px; margin-bottom: 16px; }
.header-left { display: table-cell; width: 60%; vertical-align: top; }
.header-right { display: table-cell; width: 40%; vertical-align: top; text-align: right; }
.company-name { font-size: 18pt; font-weight: bold; color: #1a1a2e; }
.company-sub { font-size: 8pt; color: #555; margin-top: 2px; }
.doc-title { font-size: 20pt; font-weight: bold; color: #1a1a2e; }
.po-number { font-size: 10pt; color: #444; margin-top: 4px; }
.badge { display: inline-block; padding: 2px 10px; border-radius: 3px; font-size: 8pt; font-weight: bold; text-transform: uppercase; }
.badge-draft { background: #e5e7eb; color: #374151; }
.badge-submitted { background: #dbeafe; color: #1d4ed8; }
.badge-confirmed { background: #d1fae5; color: #065f46; }
.badge-processing { background: #fef3c7; color: #92400e; }
.badge-shipped { background: #ede9fe; color: #4c1d95; }
.badge-received { background: #ecfdf5; color: #065f46; }
.badge-completed { background: #d1fae5; color: #065f46; }
.badge-cancelled { background: #fee2e2; color: #991b1b; }
.badge-rejected { background: #fee2e2; color: #991b1b; }
.meta-section { display: table; width: 100%; margin-bottom: 14px; }
.meta-col { display: table-cell; width: 50%; vertical-align: top; padding-right: 12px; }
.meta-col-right { display: table-cell; width: 50%; vertical-align: top; padding-left: 12px; }
.meta-box { border: 1px solid #d1d5db; border-radius: 4px; padding: 10px 12px; background: #f9fafb; }
.meta-box-title { font-size: 7.5pt; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; color: #6b7280; margin-bottom: 6px; border-bottom: 1px solid #e5e7eb; padding-bottom: 4px; }
.meta-row { display: table; width: 100%; margin-bottom: 3px; }
.meta-label { display: table-cell; width: 45%; font-size: 8pt; color: #6b7280; }
.meta-value { display: table-cell; font-size: 8pt; font-weight: bold; color: #111827; }
.items-section { margin-bottom: 14px; }
.section-title { font-size: 9pt; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; color: #374151; border-bottom: 1.5px solid #e5e7eb; padding-bottom: 5px; margin-bottom: 8px; }
table.items { width: 100%; border-collapse: collapse; font-size: 8.5pt; }
table.items thead tr { background: #1a1a2e; color: #fff; }
table.items thead th { padding: 7px 8px; text-align: left; font-size: 8pt; font-weight: bold; text-transform: uppercase; }
table.items thead th.right { text-align: right; }
table.items tbody tr { border-bottom: 1px solid #f3f4f6; }
table.items tbody tr.even { background: #f9fafb; }
table.items tbody td { padding: 6px 8px; color: #374151; vertical-align: top; }
table.items tbody td.right { text-align: right; }
table.items tbody td.center { text-align: center; }
.totals-section { display: table; width: 100%; margin-bottom: 16px; }
.totals-left { display: table-cell; width: 55%; vertical-align: top; padding-right: 16px; }
.totals-right { display: table-cell; width: 45%; vertical-align: top; }
.totals-box { border: 1px solid #d1d5db; border-radius: 4px; overflow: hidden; }
.totals-row { display: table; width: 100%; }
.totals-label { display: table-cell; padding: 6px 12px; font-size: 8.5pt; color: #374151; border-bottom: 1px solid #e5e7eb; }
.totals-val { display: table-cell; padding: 6px 12px; text-align: right; font-size: 8.5pt; color: #374151; border-bottom: 1px solid #e5e7eb; }
.totals-total .totals-label { font-size: 10pt; font-weight: bold; color: #1a1a2e; background: #e0e7ff; border-bottom: none; }
.totals-total .totals-val { font-size: 10pt; font-weight: bold; color: #1a1a2e; background: #e0e7ff; border-bottom: none; }
.notes-box { border: 1px solid #d1d5db; border-radius: 4px; padding: 8px 12px; font-size: 8pt; color: #374151; background: #fffbeb; }
.signatures { display: table; width: 100%; margin-top: 20px; }
.sig-col { display: table-cell; width: 33%; text-align: center; padding: 0 8px; }
.sig-label { font-size: 8pt; color: #374151; font-weight: bold; margin-bottom: 4px; }
.sig-line { border-top: 1px solid #9ca3af; margin: 40px 12px 4px; }
.sig-name { font-size: 8pt; color: #6b7280; }
.footer { border-top: 1px solid #e5e7eb; padding-top: 8px; margin-top: 10px; display: table; width: 100%; }
.footer-left { display: table-cell; font-size: 7pt; color: #9ca3af; }
.footer-right { display: table-cell; text-align: right; font-size: 7pt; color: #9ca3af; }
</style>
</head>
<body>
<div class="page">
<div class="header">
  <div class="header-left">
    <div class="company-name">SupplyFlow</div>
    <div class="company-sub">Platform Manajemen Rantai Pasok B2B</div>
  </div>
  <div class="header-right">
    <div class="doc-title">PURCHASE ORDER</div>
    <div class="po-number">{{ $po->po_number }}</div>
    <div style="margin-top: 6px;">
      @php
        $statusMap = ['DRAFT'=>'badge-draft','SUBMITTED'=>'badge-submitted','CONFIRMED'=>'badge-confirmed','PROCESSING'=>'badge-processing','SHIPPED'=>'badge-shipped','RECEIVED'=>'badge-received','COMPLETED'=>'badge-completed','CANCELLED'=>'badge-cancelled','REJECTED'=>'badge-rejected'];
        $badgeClass = $statusMap[$po->status] ?? 'badge-draft';
      @endphp
      <span class="badge {{ $badgeClass }}">{{ $po->status }}</span>
    </div>
  </div>
</div>

<div class="meta-section">
  <div class="meta-col">
    <div class="meta-box">
      <div class="meta-box-title">Pemesan (Restoran)</div>
      <div class="meta-row"><span class="meta-label">Nama</span><span class="meta-value">{{ $po->restaurant?->name ?? '-' }}</span></div>
      @if($po->restaurant?->code)<div class="meta-row"><span class="meta-label">Kode</span><span class="meta-value">{{ $po->restaurant->code }}</span></div>@endif
      @if($po->restaurant?->address)<div class="meta-row"><span class="meta-label">Alamat</span><span class="meta-value">{{ $po->restaurant->address }}{{ $po->restaurant?->city ? ', '.$po->restaurant->city : '' }}</span></div>@endif
      @if($po->restaurant?->phone_number)<div class="meta-row"><span class="meta-label">Telepon</span><span class="meta-value">{{ $po->restaurant->phone_number }}</span></div>@endif
      @if($po->restaurant?->contact_person)<div class="meta-row"><span class="meta-label">Contact Person</span><span class="meta-value">{{ $po->restaurant->contact_person }}</span></div>@endif
    </div>
  </div>
  <div class="meta-col-right">
    <div class="meta-box">
      <div class="meta-box-title">Pemasok</div>
      <div class="meta-row"><span class="meta-label">Nama</span><span class="meta-value">{{ $po->supplier?->name ?? 'PT Wiragati Utama' }}</span></div>
      @if($po->supplier?->code)<div class="meta-row"><span class="meta-label">Kode</span><span class="meta-value">{{ $po->supplier->code }}</span></div>@endif
      @if($po->supplier?->address)<div class="meta-row"><span class="meta-label">Alamat</span><span class="meta-value">{{ $po->supplier->address }}{{ $po->supplier?->city ? ', '.$po->supplier->city : '' }}</span></div>@endif
      @if($po->supplier?->phone_number)<div class="meta-row"><span class="meta-label">Telepon</span><span class="meta-value">{{ $po->supplier->phone_number }}</span></div>@endif
      @if($po->supplier?->contact_person)<div class="meta-row"><span class="meta-label">Contact Person</span><span class="meta-value">{{ $po->supplier->contact_person }}</span></div>@endif
    </div>
  </div>
</div>

<div class="meta-section">
  <div class="meta-col">
    <div class="meta-box">
      <div class="meta-box-title">Informasi Pesanan</div>
      <div class="meta-row"><span class="meta-label">Nomor PO</span><span class="meta-value">{{ $po->po_number }}</span></div>
      <div class="meta-row"><span class="meta-label">Tanggal Pesanan</span><span class="meta-value">{{ $po->order_date ? \Carbon\Carbon::parse($po->order_date)->isoFormat('D MMMM Y') : '-' }}</span></div>
      @if($po->expected_delivery_date)<div class="meta-row"><span class="meta-label">Tanggal Pengiriman</span><span class="meta-value">{{ \Carbon\Carbon::parse($po->expected_delivery_date)->isoFormat('D MMMM Y') }}</span></div>@endif
      @if($po->confirmation?->confirmation_date)<div class="meta-row"><span class="meta-label">Tanggal Konfirmasi</span><span class="meta-value">{{ \Carbon\Carbon::parse($po->confirmation->confirmation_date)->isoFormat('D MMMM Y') }}</span></div>@endif
    </div>
  </div>
  <div class="meta-col-right">
    @if($po->confirmation)
    <div class="meta-box">
      <div class="meta-box-title">Konfirmasi Supplier</div>
      <div class="meta-row"><span class="meta-label">Status</span><span class="meta-value">{{ $po->confirmation->confirmation_type === 'CONFIRMED' ? 'Dikonfirmasi' : 'Ditolak' }}</span></div>
      @if($po->confirmation->confirmedByUser?->name)<div class="meta-row"><span class="meta-label">Oleh</span><span class="meta-value">{{ $po->confirmation->confirmedByUser->name }}</span></div>@endif
      @if($po->confirmation->notes)<div class="meta-row"><span class="meta-label">Catatan</span><span class="meta-value">{{ $po->confirmation->notes }}</span></div>@endif
    </div>
    @endif
  </div>
</div>

<div class="items-section">
  <div class="section-title">Daftar Barang</div>
  <table class="items">
    <thead>
      <tr>
        <th style="width:4%">No.</th>
        <th style="width:38%">Nama Barang</th>
        <th class="right" style="width:12%">Qty</th>
        <th style="width:8%">Satuan</th>
        <th class="right" style="width:18%">Harga Satuan</th>
        <th class="right" style="width:20%">Subtotal</th>
      </tr>
    </thead>
    <tbody>
      @foreach($po->items as $idx => $item)
      <tr class="{{ $idx % 2 === 1 ? 'even' : '' }}">
        <td class="center">{{ $idx + 1 }}</td>
        <td>{{ $item->item_name_snapshot }}@if($item->item_notes)<br><span style="font-size:7.5pt;color:#6b7280;">{{ $item->item_notes }}</span>@endif</td>
        <td class="right">{{ number_format((float)$item->ordered_quantity, 2, ',', '.') }}</td>
        <td>{{ $item->unit }}</td>
        <td class="right">Rp {{ number_format((float)$item->unit_price_at_order, 0, ',', '.') }}</td>
        <td class="right">Rp {{ number_format((float)$item->subtotal_price, 0, ',', '.') }}</td>
      </tr>
      @endforeach
    </tbody>
  </table>
</div>

<div class="totals-section">
  <div class="totals-left">
    @if($po->notes)
    <div class="section-title">Catatan / Instruksi Khusus</div>
    <div class="notes-box">{{ $po->notes }}</div>
    @endif
    @if($po->rejection_reason)
    <div class="section-title" style="margin-top:8px;">Alasan Penolakan</div>
    <div class="notes-box" style="background:#fee2e2;border-color:#fca5a5;">{{ $po->rejection_reason }}</div>
    @endif
  </div>
  <div class="totals-right">
    <div class="section-title">Ringkasan Harga</div>
    <div class="totals-box">
      <div class="totals-row"><span class="totals-label">Subtotal Barang</span><span class="totals-val">Rp {{ number_format((float)$po->subtotal_amount, 0, ',', '.') }}</span></div>
      @if((float)$po->tax_amount > 0)<div class="totals-row"><span class="totals-label">Pajak</span><span class="totals-val">Rp {{ number_format((float)$po->tax_amount, 0, ',', '.') }}</span></div>@endif
      @if((float)$po->shipping_cost > 0)<div class="totals-row"><span class="totals-label">Biaya Pengiriman</span><span class="totals-val">Rp {{ number_format((float)$po->shipping_cost, 0, ',', '.') }}</span></div>@endif
      <div class="totals-row totals-total"><span class="totals-label">TOTAL</span><span class="totals-val">Rp {{ number_format((float)$po->total_amount, 0, ',', '.') }}</span></div>
    </div>
  </div>
</div>

<div class="signatures">
  <div class="sig-col"><div class="sig-label">Disiapkan Oleh</div><div class="sig-line"></div><div class="sig-name">{{ $po->restaurant?->contact_person ?? $po->restaurant?->name ?? '...' }}</div><div class="sig-name" style="font-size:7.5pt;">Perwakilan Restoran</div></div>
  <div class="sig-col"><div class="sig-label">Dikonfirmasi Oleh</div><div class="sig-line"></div><div class="sig-name">{{ $po->confirmation?->confirmedByUser?->name ?? $po->supplier?->contact_person ?? '...' }}</div><div class="sig-name" style="font-size:7.5pt;">Pemasok (Admin)</div></div>
  <div class="sig-col"><div class="sig-label">Mengetahui</div><div class="sig-line"></div><div class="sig-name">Admin SupplyFlow</div><div class="sig-name" style="font-size:7.5pt;">Platform Administrator</div></div>
</div>

<div class="footer">
  <div class="footer-left">Dokumen digenerate otomatis oleh SupplyFlow pada {{ \Carbon\Carbon::now()->isoFormat('D MMMM Y, HH:mm') }} WIB. Sah tanpa tanda tangan basah.</div>
  <div class="footer-right">SupplyFlow &copy; {{ date('Y') }}</div>
</div>
</div>
</body>
</html>

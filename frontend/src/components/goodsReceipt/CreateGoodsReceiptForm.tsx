import { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  FileText,
  Package,
  Sparkles,
  Truck,
} from 'lucide-react';
import apiClient from '../../lib/apiClient';
import { formatCurrency, formatQuantity } from '../../lib/formatters';
import type {
  CreateGoodsReceiptPayload,
  GoodsReceipt,
  GoodsReceiptItemInput,
  PendingShipment,
} from '../../types/goodsReceipt';

interface CreateGoodsReceiptFormProps {
  onSuccess: (receipt: GoodsReceipt) => void;
  onCancel: () => void;
}

export default function CreateGoodsReceiptForm({
  onSuccess,
  onCancel,
}: CreateGoodsReceiptFormProps) {
  const [pendingShipments, setPendingShipments] = useState<PendingShipment[]>([]);
  const [loadingShipments, setLoadingShipments] = useState(true);
  const [selectedShipmentId, setSelectedShipmentId] = useState<number | ''>('');
  const [receivedDate, setReceivedDate] = useState(() => {
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    return now.toISOString().slice(0, 16);
  });
  const [generalNotes, setGeneralNotes] = useState('');
  const [itemInputs, setItemInputs] = useState<Record<number, GoodsReceiptItemInput>>({});

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // ── Fetch arrived shipments ready to be received ──────────────────────────
  useEffect(() => {
    async function loadPending() {
      setLoadingShipments(true);
      try {
        const res = await apiClient.get<{ data: PendingShipment[] }>(
          '/goods-receipts/pending-shipments'
        );
        const data = res.data.data ?? [];
        setPendingShipments(data);
        if (data.length === 1) {
          selectShipment(data[0]);
        }
      } catch {
        setFormError('Gagal memuat daftar pengiriman yang tiba.');
      } finally {
        setLoadingShipments(false);
      }
    }
    loadPending();
  }, []);

  const selectedShipment = pendingShipments.find((s) => s.id === selectedShipmentId) || null;

  function selectShipment(shp: PendingShipment) {
    setSelectedShipmentId(shp.id);
    const inputs: Record<number, GoodsReceiptItemInput> = {};
    shp.items.forEach((item) => {
      inputs[item.purchase_order_item_id] = {
        purchase_order_item_id: item.purchase_order_item_id,
        received_good_qty: item.shipped_qty,
        received_damaged_qty: 0,
        received_missing_qty: 0,
        damage_reason: '',
      };
    });
    setItemInputs(inputs);
    setFormError(null);
  }

  function handleQuickAcceptAll() {
    if (!selectedShipment) return;
    const inputs: Record<number, GoodsReceiptItemInput> = {};
    selectedShipment.items.forEach((item) => {
      inputs[item.purchase_order_item_id] = {
        purchase_order_item_id: item.purchase_order_item_id,
        received_good_qty: item.shipped_qty,
        received_damaged_qty: 0,
        received_missing_qty: 0,
        damage_reason: '',
      };
    });
    setItemInputs(inputs);
  }

  function updateItemField(
    poiId: number,
    field: keyof GoodsReceiptItemInput,
    val: number | string
  ) {
    setItemInputs((prev) => ({
      ...prev,
      [poiId]: {
        ...prev[poiId],
        [field]: val,
      },
    }));
  }

  // ── Totals Calculation ────────────────────────────────────────────────────
  let totalPayable = 0;
  let allBalanced = true;
  let hasDamagedOrMissing = false;

  if (selectedShipment) {
    selectedShipment.items.forEach((item) => {
      const inp = itemInputs[item.purchase_order_item_id] || {
        received_good_qty: 0,
        received_damaged_qty: 0,
        received_missing_qty: 0,
      };
      const sum = Number(inp.received_good_qty) + Number(inp.received_damaged_qty) + Number(inp.received_missing_qty);
      if (Math.abs(sum - item.shipped_qty) > 0.001) {
        allBalanced = false;
      }
      if (Number(inp.received_damaged_qty) > 0 || Number(inp.received_missing_qty) > 0) {
        hasDamagedOrMissing = true;
      }
      totalPayable += Number(inp.received_good_qty) * item.unit_price;
    });
  }

  // ── Submit ────────────────────────────────────────────────────────────────
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedShipment) {
      setFormError('Pilih pengiriman yang akan dicatat penerimaannya.');
      return;
    }

    if (!allBalanced) {
      setFormError(
        'Jumlah kuantitas (Baik + Rusak + Kurang) harus tepat sama dengan kuantitas yang dikirim untuk setiap komoditas.'
      );
      return;
    }

    setSubmitting(true);
    setFormError(null);

    const payload: CreateGoodsReceiptPayload = {
      shipment_id: selectedShipment.id,
      received_date: new Date(receivedDate).toISOString(),
      general_notes: generalNotes.trim() || undefined,
      items: Object.values(itemInputs).map((i) => ({
        purchase_order_item_id: i.purchase_order_item_id,
        received_good_qty: Number(i.received_good_qty),
        received_damaged_qty: Number(i.received_damaged_qty) || 0,
        received_missing_qty: Number(i.received_missing_qty) || 0,
        damage_reason: Number(i.received_damaged_qty) > 0 ? i.damage_reason?.trim() : undefined,
      })),
    };

    try {
      const res = await apiClient.post<{ success: boolean; data: GoodsReceipt }>(
        '/goods-receipts',
        payload
      );
      onSuccess(res.data.data);
    } catch (err: unknown) {
      const e = err as {
        response?: {
          data?: {
            message?: string;
            errors?: Record<string, string[]>;
          };
        };
      };
      const msgs = e?.response?.data?.errors
        ? Object.values(e.response.data.errors).flat().join(' ')
        : (e?.response?.data?.message ?? 'Gagal menyimpan penerimaan barang.');
      setFormError(msgs);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="sf-card" style={{ maxWidth: '960px', margin: '0 auto' }}>
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
          marginBottom: '1.5rem',
          paddingBottom: '1rem',
          borderBottom: '1px solid var(--sf-border-subtle)',
        }}
      >
        <button
          type="button"
          className="sf-btn sf-btn-ghost sf-btn-sm"
          onClick={onCancel}
          style={{ padding: '0.375rem 0.625rem' }}
        >
          <ArrowLeft size={16} /> Kembali
        </button>
        <div>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0 }}>
            Catat Penerimaan Barang (Goods Receipt)
          </h2>
          <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--sf-text-muted)' }}>
            Periksa kondisi fisik kiriman dan sesuaikan kuantitas baik, rusak, atau kurang
          </p>
        </div>
      </div>

      {formError && (
        <div
          className="sf-alert sf-alert-danger"
          style={{
            marginBottom: '1.25rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <AlertCircle size={16} /> {formError}
        </div>
      )}

      {loadingShipments ? (
        <div style={{ textAlign: 'center', padding: '3rem' }}>
          <div className="sf-loading-spinner" />
          <p style={{ marginTop: '0.75rem', color: 'var(--sf-text-muted)' }}>
            Memuat pengiriman yang siap diterima...
          </p>
        </div>
      ) : pendingShipments.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '3rem 1rem' }}>
          <Package size={42} style={{ color: 'var(--sf-text-muted)', marginBottom: '0.75rem' }} />
          <h3 style={{ fontSize: '1.125rem', fontWeight: 600, marginBottom: '0.25rem' }}>
            Tidak Ada Pengiriman yang Menunggu Penerimaan
          </h3>
          <p style={{ color: 'var(--sf-text-muted)', fontSize: '0.875rem', maxWidth: '460px', margin: '0 auto 1.5rem' }}>
            Saat ini tidak ada pengiriman berstatus <strong>ARRIVED (Tiba di Lokasi)</strong> yang belum dicatat penerimaannya.
          </p>
          <button type="button" className="sf-btn sf-btn-secondary" onClick={onCancel}>
            Kembali ke Daftar Penerimaan
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit}>
          {/* 1. Pilih Pengiriman */}
          <div style={{ marginBottom: '1.5rem' }}>
            <label className="sf-form-label" htmlFor="shipment-select" style={{ fontWeight: 600 }}>
              Pilih Pengiriman yang Tiba *
            </label>
            <select
              id="shipment-select"
              className="sf-form-input"
              value={selectedShipmentId}
              onChange={(e) => {
                const id = Number(e.target.value);
                const shp = pendingShipments.find((s) => s.id === id);
                if (shp) selectShipment(shp);
                else setSelectedShipmentId('');
              }}
              required
            >
              <option value="">-- Pilih Pengiriman Tiba --</option>
              {pendingShipments.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.shipment_number} — {s.supplier_name} (PO: {s.po_number}) — {s.courier_name}
                </option>
              ))}
            </select>
          </div>

          {/* 2. Informasi Pengiriman Terpilih */}
          {selectedShipment && (
            <>
              <div
                style={{
                  background: 'var(--sf-bg)',
                  border: '1px solid var(--sf-border-subtle)',
                  borderRadius: 'var(--sf-radius)',
                  padding: '1rem',
                  marginBottom: '1.5rem',
                }}
              >
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
                  <div>
                    <span style={{ fontSize: '0.75rem', color: 'var(--sf-text-muted)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                      <Building2 size={13} /> Supplier
                    </span>
                    <strong style={{ fontSize: '0.875rem' }}>{selectedShipment.supplier_name}</strong>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.75rem', color: 'var(--sf-text-muted)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                      <FileText size={13} /> Purchase Order
                    </span>
                    <strong style={{ fontSize: '0.875rem', fontFamily: 'monospace' }}>{selectedShipment.po_number}</strong>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.75rem', color: 'var(--sf-text-muted)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                      <Truck size={13} /> Kurir / Resi
                    </span>
                    <strong style={{ fontSize: '0.875rem' }}>
                      {selectedShipment.courier_name} {selectedShipment.tracking_number ? `(${selectedShipment.tracking_number})` : ''}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Tanggal & Waktu Terima */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '1rem', marginBottom: '1.5rem' }}>
                <div>
                  <label className="sf-form-label" htmlFor="received-date" style={{ fontWeight: 600 }}>
                    <Calendar size={14} style={{ display: 'inline', marginRight: '0.35rem' }} />
                    Waktu Pemeriksaan & Penerimaan Fisik *
                  </label>
                  <input
                    id="received-date"
                    type="datetime-local"
                    className="sf-form-input"
                    value={receivedDate}
                    onChange={(e) => setReceivedDate(e.target.value)}
                    required
                  />
                </div>
              </div>

              {/* Tabel Verifikasi Kuantitas Item */}
              <div style={{ marginBottom: '1.5rem' }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '0.75rem',
                    flexWrap: 'wrap',
                    gap: '0.5rem',
                  }}
                >
                  <div className="sf-section-header" style={{ margin: 0 }}>
                    <Package size={16} /> Verifikasi Komoditas ({selectedShipment.items.length} Item)
                  </div>
                  <button
                    type="button"
                    className="sf-btn sf-btn-outline sf-btn-sm"
                    onClick={handleQuickAcceptAll}
                    title="Isi otomatis seluruh barang diterima dalam kondisi baik"
                  >
                    <Sparkles size={14} /> Terima Sempurna Semua
                  </button>
                </div>

                <div style={{ overflowX: 'auto' }}>
                  <table className="sf-table">
                    <thead>
                      <tr>
                        <th style={{ minWidth: '180px' }}>Komoditas</th>
                        <th className="sf-text-right" style={{ width: '90px' }}>Dikirim</th>
                        <th style={{ width: '110px' }} className="sf-text-right">Diterima Baik</th>
                        <th style={{ width: '110px' }} className="sf-text-right">Rusak / Bonyok</th>
                        <th style={{ width: '110px' }} className="sf-text-right">Kurang / Susut</th>
                        <th className="sf-text-right" style={{ width: '130px' }}>Subtotal Bayar</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedShipment.items.map((item) => {
                        const poiId = item.purchase_order_item_id;
                        const input = itemInputs[poiId] || {
                          received_good_qty: item.shipped_qty,
                          received_damaged_qty: 0,
                          received_missing_qty: 0,
                          damage_reason: '',
                        };

                        const good = Number(input.received_good_qty) || 0;
                        const damaged = Number(input.received_damaged_qty) || 0;
                        const missing = Number(input.received_missing_qty) || 0;
                        const sum = good + damaged + missing;
                        const isBalanced = Math.abs(sum - item.shipped_qty) < 0.001;
                        const diff = item.shipped_qty - sum;

                        const itemSubtotal = good * item.unit_price;

                        return (
                          <tr key={item.id} style={{ verticalAlign: 'top' }}>
                            <td>
                              <strong>{item.item_name}</strong>
                              <div style={{ fontSize: '0.75rem', color: 'var(--sf-text-muted)' }}>
                                Harga: {formatCurrency(item.unit_price)} / {item.unit}
                              </div>

                              {/* Status seimbang per item */}
                              <div style={{ marginTop: '0.35rem' }}>
                                {isBalanced ? (
                                  <span
                                    style={{
                                      fontSize: '0.72rem',
                                      color: 'var(--sf-success)',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '0.2rem',
                                      fontWeight: 600,
                                    }}
                                  >
                                    <CheckCircle2 size={12} /> Seimbang ({sum} {item.unit})
                                  </span>
                                ) : (
                                  <span
                                    style={{
                                      fontSize: '0.72rem',
                                      color: 'var(--sf-danger)',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '0.2rem',
                                      fontWeight: 600,
                                    }}
                                  >
                                    <AlertTriangle size={12} />
                                    {diff > 0
                                      ? `Kurang ${formatQuantity(diff)} ${item.unit} belum dialokasikan`
                                      : `Kelebihan ${formatQuantity(Math.abs(diff))} ${item.unit}`}
                                  </span>
                                )}
                              </div>

                              {/* Input keterangan kerusakan jika ada */}
                              {damaged > 0 && (
                                <div style={{ marginTop: '0.5rem' }}>
                                  <input
                                    type="text"
                                    className="sf-form-input"
                                    style={{ fontSize: '0.8rem', padding: '0.25rem 0.5rem' }}
                                    placeholder="Alasan kerusakan (cth: memar di bagian bawah)..."
                                    value={input.damage_reason || ''}
                                    onChange={(e) => updateItemField(poiId, 'damage_reason', e.target.value)}
                                  />
                                </div>
                              )}
                            </td>

                            <td className="sf-text-right sf-mono" style={{ paddingTop: '1rem', fontWeight: 600 }}>
                              {formatQuantity(item.shipped_qty)} {item.unit}
                            </td>

                            <td>
                              <input
                                type="number"
                                step="any"
                                min="0"
                                max={item.shipped_qty}
                                className="sf-form-input sf-text-right sf-mono"
                                style={{ padding: '0.375rem 0.5rem' }}
                                value={input.received_good_qty}
                                onChange={(e) => updateItemField(poiId, 'received_good_qty', e.target.value)}
                                required
                              />
                            </td>

                            <td>
                              <input
                                type="number"
                                step="any"
                                min="0"
                                max={item.shipped_qty}
                                className="sf-form-input sf-text-right sf-mono"
                                style={{
                                  padding: '0.375rem 0.5rem',
                                  color: damaged > 0 ? 'var(--sf-danger)' : undefined,
                                  borderColor: damaged > 0 ? 'var(--sf-danger)' : undefined,
                                }}
                                value={input.received_damaged_qty}
                                onChange={(e) => updateItemField(poiId, 'received_damaged_qty', e.target.value)}
                              />
                            </td>

                            <td>
                              <input
                                type="number"
                                step="any"
                                min="0"
                                max={item.shipped_qty}
                                className="sf-form-input sf-text-right sf-mono"
                                style={{
                                  padding: '0.375rem 0.5rem',
                                  color: missing > 0 ? 'var(--sf-warning)' : undefined,
                                  borderColor: missing > 0 ? 'var(--sf-warning)' : undefined,
                                }}
                                value={input.received_missing_qty}
                                onChange={(e) => updateItemField(poiId, 'received_missing_qty', e.target.value)}
                              />
                            </td>

                            <td className="sf-text-right sf-mono" style={{ paddingTop: '1rem', fontWeight: 600 }}>
                              {formatCurrency(itemSubtotal)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td colSpan={5} style={{ textAlign: 'right', fontWeight: 600, paddingTop: '0.75rem' }}>
                          Estimasi Tagihan Bersih (Barang Diterima Baik):
                        </td>
                        <td
                          className="sf-text-right sf-mono"
                          style={{
                            fontWeight: 700,
                            fontSize: '1.05rem',
                            color: 'var(--sf-primary)',
                            paddingTop: '0.75rem',
                          }}
                        >
                          {formatCurrency(totalPayable)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* Catatan Umum */}
              <div style={{ marginBottom: '1.5rem' }}>
                <label className="sf-form-label" htmlFor="general-notes">
                  Catatan Pemeriksaan Penerimaan (Opsional)
                </label>
                <textarea
                  id="general-notes"
                  className="sf-form-input"
                  rows={3}
                  placeholder="Tambahkan catatan penerimaan cth: armada tiba tepat waktu, kondisi peti utuh..."
                  value={generalNotes}
                  onChange={(e) => setGeneralNotes(e.target.value)}
                />
              </div>

              {/* Status Kondisi Keseluruhan Banner */}
              <div
                style={{
                  padding: '0.875rem 1rem',
                  borderRadius: 'var(--sf-radius)',
                  background: hasDamagedOrMissing ? 'rgba(237, 108, 2, 0.08)' : 'rgba(46, 125, 50, 0.08)',
                  border: `1px solid ${hasDamagedOrMissing ? 'rgba(237, 108, 2, 0.25)' : 'rgba(46, 125, 50, 0.25)'}`,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.75rem',
                  marginBottom: '1.5rem',
                }}
              >
                {hasDamagedOrMissing ? (
                  <AlertTriangle size={18} style={{ color: 'var(--sf-warning)', flexShrink: 0 }} />
                ) : (
                  <CheckCircle2 size={18} style={{ color: 'var(--sf-success)', flexShrink: 0 }} />
                )}
                <div style={{ fontSize: '0.85rem' }}>
                  {hasDamagedOrMissing ? (
                    <>
                      <strong>Kondisi: Ditemukan Kendala (ISSUES_FOUND).</strong> Ditemukan barang rusak atau kurang. Nilai tagihan disesuaikan hanya untuk barang yang diterima baik ({formatCurrency(totalPayable)}).
                    </>
                  ) : (
                    <>
                      <strong>Kondisi: Sesuai & Lengkap (GOOD).</strong> Seluruh kuantitas diterima dalam kondisi baik.
                    </>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button
                  type="button"
                  className="sf-btn sf-btn-secondary"
                  onClick={onCancel}
                  disabled={submitting}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="sf-btn sf-btn-primary"
                  disabled={submitting || !allBalanced}
                >
                  <CheckCircle2 size={16} />
                  {submitting ? 'Menyimpan...' : 'Konfirmasi & Simpan Penerimaan Barang'}
                </button>
              </div>
            </>
          )}
        </form>
      )}
    </div>
  );
}

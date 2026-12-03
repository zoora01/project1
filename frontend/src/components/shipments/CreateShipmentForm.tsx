import { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  Info,
  Minus,
  Package,
  Plus,
  Truck,
} from 'lucide-react';
import apiClient from '../../lib/apiClient';
import { formatCurrency, formatDate, formatQuantity } from '../../lib/formatters';
import type { CreateShipmentPayload, ReadyOrder, ReadyOrderItem } from '../../types/shipment';

interface Props {
  onBack: () => void;
  onCreated: () => void;
}

interface CartItem extends ReadyOrderItem {
  shipped_quantity: number;
}

export default function CreateShipmentForm({ onBack, onCreated }: Props) {
  const [readyOrders, setReadyOrders] = useState<ReadyOrder[]>([]);
  const [selectedPO, setSelectedPO] = useState<ReadyOrder | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Form fields
  const [shippingDate, setShippingDate] = useState('');
  const [courierName, setCourierName] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [driverName, setDriverName] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [estimatedArrival, setEstimatedArrival] = useState('');
  const [shippingNotes, setShippingNotes] = useState('');
  const [initialStatus, setInitialStatus] = useState<'PREPARING' | 'IN_TRANSIT'>('PREPARING');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  useEffect(() => {
    fetchReadyOrders();
    // Default shipping date to now
    const now = new Date();
    setShippingDate(now.toISOString().slice(0, 16));
  }, []);

  async function fetchReadyOrders() {
    setLoadingOrders(true);
    try {
      const res = await apiClient.get<{ data: ReadyOrder[] }>('/shipments/ready-orders');
      setReadyOrders(res.data.data ?? []);
    } catch {
      setError('Gagal memuat daftar PO yang siap dikirim.');
    } finally {
      setLoadingOrders(false);
    }
  }

  function selectPO(po: ReadyOrder) {
    setSelectedPO(po);
    // Pre-fill cart with all items at full remaining quantity
    setCart(
      po.items
        .filter((i) => i.remaining_quantity > 0)
        .map((i) => ({ ...i, shipped_quantity: i.remaining_quantity }))
    );
    setSubmitError(null);
    setFieldErrors({});
  }

  function updateQty(itemId: number, delta: number) {
    setCart((prev) =>
      prev.map((c) => {
        if (c.id !== itemId) return c;
        const newQty = Math.max(0, Math.min(c.remaining_quantity, +(c.shipped_quantity + delta).toFixed(2)));
        return { ...c, shipped_quantity: newQty };
      })
    );
  }

  function setQtyDirect(itemId: number, val: string) {
    const parsed = parseFloat(val);
    if (isNaN(parsed)) return;
    setCart((prev) =>
      prev.map((c) => {
        if (c.id !== itemId) return c;
        return { ...c, shipped_quantity: Math.max(0, Math.min(c.remaining_quantity, parsed)) };
      })
    );
  }

  const activeItems = cart.filter((c) => c.shipped_quantity > 0);
  const totalValue = activeItems.reduce((sum, c) => sum + c.shipped_quantity * c.unit_price, 0);

  async function handleSubmit() {
    if (!selectedPO) return;
    if (!shippingDate) { setSubmitError('Tanggal pengiriman wajib diisi.'); return; }
    if (!courierName.trim()) { setSubmitError('Nama kurir / armada wajib diisi.'); return; }
    if (activeItems.length === 0) { setSubmitError('Minimal satu item harus memiliki kuantitas kirim > 0.'); return; }

    setSubmitting(true);
    setSubmitError(null);
    setFieldErrors({});

    const payload: CreateShipmentPayload = {
      purchase_order_id: selectedPO.id,
      shipping_date: shippingDate.replace('T', ' ') + ':00',
      courier_name: courierName,
      vehicle_number: vehicleNumber || undefined,
      driver_name: driverName || undefined,
      tracking_number: trackingNumber || undefined,
      estimated_arrival: estimatedArrival ? estimatedArrival.replace('T', ' ') + ':00' : undefined,
      status: initialStatus,
      shipping_notes: shippingNotes || undefined,
      items: activeItems.map((c) => ({
        purchase_order_item_id: c.id,
        shipped_quantity: c.shipped_quantity,
      })),
    };

    try {
      await apiClient.post('/shipments', payload);
      onCreated();
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string; errors?: Record<string, string[]> } } };
      const msg = e?.response?.data?.message ?? 'Gagal membuat pengiriman. Periksa data Anda.';
      const errs = e?.response?.data?.errors ?? {};
      setSubmitError(msg);
      setFieldErrors(errs);
    } finally {
      setSubmitting(false);
    }
  }

  // ── Render ──────────────────────────────────────────────────────────────
  return (
    <div className="sf-page-content">
      {/* Header */}
      <div className="sf-page-header" style={{ marginBottom: '1.25rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <button className="sf-btn sf-btn-ghost" onClick={onBack} title="Kembali ke daftar pengiriman">
            <ArrowLeft size={16} /> Kembali
          </button>
          <div>
            <h1 className="sf-page-title">Buat Pengiriman Baru</h1>
            <p className="sf-page-subtitle">Pilih Purchase Order dan tentukan detail armada pengiriman.</p>
          </div>
        </div>
      </div>

      {/* Step 1: Pilih PO */}
      {!selectedPO ? (
        <div className="sf-card">
          <div className="sf-card-header">
            <h2 className="sf-card-title">
              <Package size={16} /> Pilih Purchase Order Siap Kirim
            </h2>
          </div>
          <div className="sf-card-body">
            {loadingOrders ? (
              <div className="sf-empty-state">
                <div className="sf-loading-spinner" style={{ width: 28, height: 28 }} />
                <p>Memuat daftar PO…</p>
              </div>
            ) : error ? (
              <div className="sf-alert sf-alert-error">
                <AlertCircle size={15} /> {error}
              </div>
            ) : readyOrders.length === 0 ? (
              <div className="sf-empty-state">
                <CheckCircle2 size={36} style={{ opacity: 0.3 }} />
                <p>Tidak ada Purchase Order CONFIRMED / PROCESSING yang memiliki sisa kuantitas untuk dikirim.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                {readyOrders.map((po) => (
                  <button
                    key={po.id}
                    className="sf-po-select-card"
                    onClick={() => selectPO(po)}
                    style={{
                      textAlign: 'left', width: '100%', cursor: 'pointer',
                      background: 'var(--sf-surface)', border: '1px solid var(--sf-border)',
                      borderRadius: 'var(--sf-radius)', padding: '0.875rem',
                      transition: 'border-color 0.15s, box-shadow 0.15s',
                    }}
                    onMouseEnter={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--sf-primary)'; }}
                    onMouseLeave={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--sf-border)'; }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.375rem' }}>
                      <strong className="sf-mono">{po.po_number}</strong>
                      <span className="sf-badge sf-badge-info">{po.status}</span>
                    </div>
                    <div style={{ display: 'flex', gap: '1rem', fontSize: '0.8rem', color: 'var(--sf-text-secondary)' }}>
                      <span><Building2 size={11} /> {po.restaurant_name}</span>
                      {po.expected_delivery_date && (
                        <span><Calendar size={11} /> Est. {formatDate(po.expected_delivery_date)}</span>
                      )}
                      <span><Package size={11} /> {po.items.length} item(s)</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Step 2: Form pengiriman */
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: '1rem', alignItems: 'start' }}>
          {/* Left: detail form */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {/* Info PO terpilih */}
            <div className="sf-card">
              <div className="sf-card-body" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--sf-text-muted)' }}>Purchase Order dipilih</div>
                  <strong className="sf-mono">{selectedPO.po_number}</strong>
                  <span style={{ marginLeft: '0.5rem', fontSize: '0.8rem', color: 'var(--sf-text-secondary)' }}>
                    — {selectedPO.restaurant_name}
                  </span>
                </div>
                <button className="sf-btn sf-btn-ghost" onClick={() => { setSelectedPO(null); setCart([]); }}>
                  Ganti PO
                </button>
              </div>
            </div>

            {/* Armada */}
            <div className="sf-card">
              <div className="sf-card-header">
                <h2 className="sf-card-title"><Truck size={15} /> Detail Armada</h2>
              </div>
              <div className="sf-card-body" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.875rem' }}>
                <div className="sf-form-group" style={{ gridColumn: '1 / -1' }}>
                  <label className="sf-label">Tanggal Pengiriman <span style={{ color: 'red' }}>*</span></label>
                  <input type="datetime-local" className="sf-input" value={shippingDate} onChange={e => setShippingDate(e.target.value)} />
                </div>
                <div className="sf-form-group" style={{ gridColumn: '1 / -1' }}>
                  <label className="sf-label">Kurir / Armada <span style={{ color: 'red' }}>*</span></label>
                  <input type="text" className="sf-input" placeholder="cth. Armada Toko, Deliveree, Lalamove" value={courierName} onChange={e => setCourierName(e.target.value)} />
                </div>
                <div className="sf-form-group">
                  <label className="sf-label">No. Kendaraan</label>
                  <input type="text" className="sf-input" placeholder="B 1234 WRT" value={vehicleNumber} onChange={e => setVehicleNumber(e.target.value)} />
                </div>
                <div className="sf-form-group">
                  <label className="sf-label">Nama Pengemudi</label>
                  <input type="text" className="sf-input" placeholder="Nama pengemudi" value={driverName} onChange={e => setDriverName(e.target.value)} />
                </div>
                <div className="sf-form-group">
                  <label className="sf-label">No. Resi / Tracking</label>
                  <input type="text" className="sf-input" placeholder="Opsional" value={trackingNumber} onChange={e => setTrackingNumber(e.target.value)} />
                </div>
                <div className="sf-form-group">
                  <label className="sf-label">Estimasi Tiba</label>
                  <input type="datetime-local" className="sf-input" value={estimatedArrival} onChange={e => setEstimatedArrival(e.target.value)} min={shippingDate} />
                </div>
                <div className="sf-form-group" style={{ gridColumn: '1 / -1' }}>
                  <label className="sf-label">Catatan Pengiriman</label>
                  <textarea className="sf-input" rows={3} placeholder="Petunjuk khusus, penerima, dsb." value={shippingNotes} onChange={e => setShippingNotes(e.target.value)} style={{ resize: 'vertical' }} />
                </div>
                <div className="sf-form-group" style={{ gridColumn: '1 / -1' }}>
                  <label className="sf-label">Status Awal</label>
                  <select className="sf-select" value={initialStatus} onChange={e => setInitialStatus(e.target.value as 'PREPARING' | 'IN_TRANSIT')}>
                    <option value="PREPARING">PREPARING — Persiapan (stok belum dikurangi)</option>
                    <option value="IN_TRANSIT">IN_TRANSIT — Langsung diberangkatkan (stok dikurangi)</option>
                  </select>
                  {initialStatus === 'IN_TRANSIT' && (
                    <p className="sf-form-hint" style={{ display: 'flex', gap: '0.25rem', alignItems: 'flex-start', color: 'var(--sf-warning-text)' }}>
                      <AlertTriangle size={13} style={{ marginTop: 2, flexShrink: 0 }} />
                      Stok produk akan langsung dikurangi saat pengiriman dibuat.
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Item kuantitas */}
            <div className="sf-card">
              <div className="sf-card-header">
                <h2 className="sf-card-title"><Package size={15} /> Kuantitas Item</h2>
                <span style={{ fontSize: '0.75rem', color: 'var(--sf-text-muted)' }}>
                  Atur berapa banyak setiap item yang dikirim dalam pengiriman ini.
                </span>
              </div>
              <div className="sf-card-body">
                <table className="sf-table">
                  <thead>
                    <tr>
                      <th>Komoditas</th>
                      <th className="sf-text-right">Sisa Kirim</th>
                      <th className="sf-text-right">Kuantitas Kirim</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cart.map((item) => (
                      <tr key={item.id} style={{ opacity: item.shipped_quantity === 0 ? 0.5 : 1 }}>
                        <td>
                          <div style={{ fontWeight: 500 }}>{item.item_name_snapshot}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--sf-text-muted)' }}>
                            Harga: {formatCurrency(item.unit_price)} / {item.unit}
                          </div>
                        </td>
                        <td className="sf-text-right sf-mono" style={{ color: 'var(--sf-text-secondary)' }}>
                          {formatQuantity(item.remaining_quantity)} {item.unit}
                        </td>
                        <td className="sf-text-right">
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', justifyContent: 'flex-end' }}>
                            <button
                              className="sf-btn sf-btn-ghost"
                              style={{ padding: '0.25rem', minWidth: 0 }}
                              onClick={() => updateQty(item.id, -1)}
                              disabled={item.shipped_quantity <= 0}
                            >
                              <Minus size={13} />
                            </button>
                            <input
                              type="number"
                              className="sf-input"
                              style={{ width: '80px', textAlign: 'right', padding: '0.25rem 0.5rem' }}
                              min={0}
                              max={item.remaining_quantity}
                              step={0.1}
                              value={item.shipped_quantity}
                              onChange={e => setQtyDirect(item.id, e.target.value)}
                            />
                            <button
                              className="sf-btn sf-btn-ghost"
                              style={{ padding: '0.25rem', minWidth: 0 }}
                              onClick={() => updateQty(item.id, 1)}
                              disabled={item.shipped_quantity >= item.remaining_quantity}
                            >
                              <Plus size={13} />
                            </button>
                            <span style={{ fontSize: '0.75rem', color: 'var(--sf-text-muted)', minWidth: '2rem' }}>{item.unit}</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Right: summary sidebar */}
          <div style={{ position: 'sticky', top: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div className="sf-card">
              <div className="sf-card-header">
                <h3 className="sf-card-title">Ringkasan Pengiriman</h3>
              </div>
              <div className="sf-card-body">
                {activeItems.length === 0 ? (
                  <div className="sf-empty-state" style={{ padding: '1rem 0' }}>
                    <Info size={24} style={{ opacity: 0.3 }} />
                    <p style={{ fontSize: '0.8rem' }}>Belum ada item dengan kuantitas &gt; 0.</p>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {activeItems.map((item) => (
                      <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                        <span style={{ color: 'var(--sf-text-secondary)', maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {item.item_name_snapshot}
                        </span>
                        <span className="sf-mono">
                          {formatQuantity(item.shipped_quantity)} {item.unit}
                        </span>
                      </div>
                    ))}
                    <div style={{ borderTop: '1px solid var(--sf-border)', paddingTop: '0.5rem', display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                      <span>Total Nilai</span>
                      <span style={{ color: 'var(--sf-primary)' }}>{formatCurrency(totalValue)}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Error */}
            {(submitError || Object.keys(fieldErrors).length > 0) && (
              <div className="sf-alert sf-alert-error">
                <AlertCircle size={15} />
                <div>
                  <div>{submitError}</div>
                  {Object.entries(fieldErrors).map(([k, v]) => (
                    <div key={k} style={{ fontSize: '0.8rem' }}>{v.join(', ')}</div>
                  ))}
                </div>
              </div>
            )}

            <button
              className="sf-btn sf-btn-primary"
              style={{ width: '100%' }}
              onClick={handleSubmit}
              disabled={submitting || activeItems.length === 0}
            >
              <Truck size={15} />
              {submitting ? 'Membuat pengiriman...' : 'Buat Pengiriman'}
            </button>

            <button className="sf-btn sf-btn-ghost" style={{ width: '100%' }} onClick={onBack} disabled={submitting}>
              Batal
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

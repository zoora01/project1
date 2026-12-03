import { useState, useEffect, useCallback } from 'react';
import {
  AlertCircle,
  Building2,
  Check,
  CreditCard,
  FileUp,
  Info,
  Loader2,
  Receipt,
  X,
} from 'lucide-react';
import Modal from '../common/Modal';
import apiClient from '../../lib/apiClient';
import { formatCurrency, formatDate } from '../../lib/formatters';
import type { Payment, UnpaidOrder } from '../../types/payment';

interface CreatePaymentFormProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (payment: Payment) => void;
  initialPurchaseOrderId?: number;
}

export default function CreatePaymentForm({
  isOpen,
  onClose,
  onSuccess,
  initialPurchaseOrderId,
}: CreatePaymentFormProps) {
  const [unpaidOrders, setUnpaidOrders] = useState<UnpaidOrder[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  const [selectedOrderId, setSelectedOrderId] = useState<number | ''>(
    initialPurchaseOrderId || ''
  );
  const [amountPaid, setAmountPaid] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<string>('BANK_TRANSFER');
  const [paymentDate, setPaymentDate] = useState<string>(() =>
    new Date().toISOString().split('T')[0]
  );
  const [referenceNumber, setReferenceNumber] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [proofFile, setProofFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const resetForm = useCallback(() => {
    setSelectedOrderId(initialPurchaseOrderId || '');
    setAmountPaid('');
    setPaymentMethod('BANK_TRANSFER');
    setPaymentDate(new Date().toISOString().split('T')[0]);
    setReferenceNumber('');
    setNotes('');
    setProofFile(null);
    setErrorMessage(null);
    setFieldErrors({});
  }, [initialPurchaseOrderId]);

  const loadUnpaidOrders = useCallback(async () => {
    setLoadingOrders(true);
    setErrorMessage(null);
    try {
      const response = await apiClient.get('/payments/unpaid-orders');
      if (response.data.success) {
        setUnpaidOrders(response.data.data);
        if (initialPurchaseOrderId) {
          const match = response.data.data.find(
            (o: UnpaidOrder) => o.id === initialPurchaseOrderId
          );
          if (match) {
            setSelectedOrderId(match.id);
            setAmountPaid(String(match.remaining_payable));
          }
        }
      }
    } catch (err: unknown) {
      const errObj = err as { response?: { data?: { message?: string } } };
      setErrorMessage(
        errObj.response?.data?.message || 'Gagal memuat daftar pesanan belum lunas.'
      );
    } finally {
      setLoadingOrders(false);
    }
  }, [initialPurchaseOrderId]);

  useEffect(() => {
    if (isOpen) {
      loadUnpaidOrders();
    } else {
      resetForm();
    }
  }, [isOpen, loadUnpaidOrders, resetForm]);

  const selectedOrder = unpaidOrders.find((o) => o.id === Number(selectedOrderId));

  const handleOrderChange = (orderId: number) => {
    setSelectedOrderId(orderId);
    const order = unpaidOrders.find((o) => o.id === orderId);
    if (order) {
      setAmountPaid(String(order.remaining_payable));
    } else {
      setAmountPaid('');
    }
    setFieldErrors({});
    setErrorMessage(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setProofFile(null);
      return;
    }

    // Client-side file size check (5MB)
    if (file.size > 5 * 1024 * 1024) {
      setFieldErrors((prev) => ({
        ...prev,
        proof_file: 'Ukuran file bukti transfer tidak boleh melebihi 5MB.',
      }));
      setProofFile(null);
      return;
    }

    setFieldErrors((prev) => {
      const copy = { ...prev };
      delete copy.proof_file;
      return copy;
    });
    setProofFile(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setFieldErrors({});

    if (!selectedOrderId) {
      setFieldErrors((prev) => ({
        ...prev,
        purchase_order_id: 'Silakan pilih pesanan yang akan dibayar.',
      }));
      return;
    }

    const numAmount = parseFloat(amountPaid);
    if (isNaN(numAmount) || numAmount <= 0) {
      setFieldErrors((prev) => ({
        ...prev,
        amount_paid: 'Nominal pembayaran harus lebih dari Rp 0.',
      }));
      return;
    }

    if (selectedOrder && numAmount > selectedOrder.remaining_payable) {
      setFieldErrors((prev) => ({
        ...prev,
        amount_paid: `Nominal tidak boleh melebihi sisa tagihan (${formatCurrency(
          selectedOrder.remaining_payable
        )}).`,
      }));
      return;
    }

    if (!proofFile) {
      setFieldErrors((prev) => ({
        ...prev,
        proof_file: 'Berkas bukti pembayaran transfer wajib diunggah.',
      }));
      return;
    }

    const formData = new FormData();
    formData.append('purchase_order_id', String(selectedOrderId));
    formData.append('amount_paid', String(numAmount));
    formData.append('payment_method', paymentMethod);
    formData.append('payment_date', paymentDate);
    if (referenceNumber.trim()) {
      formData.append('reference_number', referenceNumber.trim());
    }
    if (notes.trim()) {
      formData.append('notes', notes.trim());
    }
    formData.append('proof_file', proofFile);

    setSubmitting(true);
    try {
      const response = await apiClient.post('/payments', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      if (response.data.success) {
        onSuccess(response.data.data);
        onClose();
      } else {
        setErrorMessage(response.data.message || 'Gagal mengajukan pembayaran.');
      }
    } catch (err: unknown) {
      const errorObj = err as {
        response?: {
          status?: number;
          data?: {
            message?: string;
            errors?: Record<string, string[]>;
          };
        };
      };

      if (errorObj.response?.status === 422 && errorObj.response.data?.errors) {
        const backendErrors: Record<string, string> = {};
        for (const [key, msgs] of Object.entries(errorObj.response.data.errors)) {
          backendErrors[key] = msgs[0];
        }
        setFieldErrors(backendErrors);
        setErrorMessage(
          errorObj.response.data.message || 'Harap periksa kembali isian formulir.'
        );
      } else {
        setErrorMessage(
          errorObj.response?.data?.message || 'Terjadi kesalahan sistem saat menyimpan pembayaran.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const footer = (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 10, width: '100%' }}>
      <button
        type="button"
        onClick={onClose}
        disabled={submitting}
        className="sf-btn sf-btn--secondary"
      >
        Batal
      </button>

      <button
        type="button"
        onClick={handleSubmit}
        disabled={submitting || !selectedOrderId || !proofFile}
        className="sf-btn sf-btn-primary"
      >
        {submitting ? (
          <>
            <Loader2 size={14} className="sf-btn-spinner" />
            <span>Mengajukan Pembayaran...</span>
          </>
        ) : (
          <>
            <Check size={14} />
            <span>Ajukan Pembayaran</span>
          </>
        )}
      </button>
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Ajukan Pembayaran Pesanan"
      size="lg"
      footer={footer}
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Error Alert */}
        {errorMessage && (
          <div className="sf-alert sf-alert-danger" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertCircle size={16} style={{ flexShrink: 0 }} />
            <div style={{ fontSize: 13, fontWeight: 500 }}>{errorMessage}</div>
          </div>
        )}

        {/* PO Selection Group */}
        <div className="sf-form-group">
          <label className="sf-form-label sf-form-label-required">
            Pilih Pesanan (Purchase Order) Belum Lunas
          </label>
          {loadingOrders ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--sf-text-muted)', padding: '6px 0' }}>
              <Loader2 size={15} className="sf-btn-spinner" />
              <span>Memuat daftar pesanan yang dapat dibayar...</span>
            </div>
          ) : unpaidOrders.length === 0 ? (
            <div className="sf-alert sf-alert-warning" style={{ fontSize: 12.5, lineHeight: 1.4 }}>
              <Info size={15} style={{ flexShrink: 0 }} />
              <span>
                Tidak ada pesanan yang siap dibayar saat ini. Pastikan barang pesanan sudah diterima
                (Goods Receipt) oleh restoran Anda terlebih dahulu.
              </span>
            </div>
          ) : (
            <select
              value={selectedOrderId}
              onChange={(e) => handleOrderChange(Number(e.target.value))}
              disabled={submitting}
              className="sf-form-select"
              style={{
                borderColor: fieldErrors.purchase_order_id ? 'var(--sf-error-border)' : undefined,
              }}
            >
              <option value="">-- Pilih Nomor Purchase Order --</option>
              {unpaidOrders.map((order) => (
                <option key={order.id} value={order.id}>
                  {order.po_number} — {order.supplier_name} (Sisa Tagihan: {formatCurrency(order.remaining_payable)})
                </option>
              ))}
            </select>
          )}
          {fieldErrors.purchase_order_id && (
            <span className="sf-form-error">{fieldErrors.purchase_order_id}</span>
          )}
        </div>

        {/* Selected PO Summary Card */}
        {selectedOrder && (
          <div
            style={{
              backgroundColor: '#fafbfc',
              border: '1px solid var(--sf-border)',
              borderRadius: 'var(--sf-radius)',
              padding: '14px 16px',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            {/* Top: PO number and order date */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingBottom: 8,
                borderBottom: '1px solid var(--sf-border-subtle)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Receipt size={14} color="#1a4f8a" />
                <span className="sf-table-po-number" style={{ fontSize: 13 }}>
                  {selectedOrder.po_number}
                </span>
              </div>
              <span style={{ fontSize: 12, color: 'var(--sf-text-muted)' }}>
                Tanggal PO: {formatDate(selectedOrder.order_date)}
              </span>
            </div>

            {/* Middle: Supplier & Net Reconciliation */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                <Building2 size={14} color="#64748b" style={{ flexShrink: 0 }} />
                <div>
                  <div style={{ fontSize: 11, color: 'var(--sf-text-muted)' }}>Penerima Pembayaran:</div>
                  <div style={{ fontWeight: 600, color: '#1e293b' }}>{selectedOrder.supplier_name || 'CV WIRAGATI UTAMA'}</div>
                </div>
              </div>

              <div style={{ fontSize: 12 }}>
                <div style={{ fontSize: 11, color: 'var(--sf-text-muted)' }}>Total Tagihan Bersih (GR):</div>
                <div style={{ fontWeight: 600, color: '#1e293b' }}>
                  {formatCurrency(selectedOrder.total_payable)}
                </div>
              </div>
            </div>

            {/* Bank details if available */}
            {selectedOrder.supplier_bank_name && (
              <div
                style={{
                  fontSize: 12,
                  backgroundColor: '#ffffff',
                  padding: '8px 10px',
                  borderRadius: 'var(--sf-radius)',
                  border: '1px solid var(--sf-border-subtle)',
                }}
              >
                <span style={{ color: 'var(--sf-text-muted)', fontSize: 11 }}>Rekening Bank Pembayaran: </span>
                <span style={{ fontWeight: 600, color: '#1e293b' }}>
                  {selectedOrder.supplier_bank_name} &bull;{' '}
                  <span className="sf-mono" style={{ color: 'var(--sf-primary)' }}>
                    {selectedOrder.supplier_bank_account_number || '-'}
                  </span>{' '}
                  ({selectedOrder.supplier_bank_account_holder || selectedOrder.supplier_name})
                </span>
              </div>
            )}

            {/* Goods receipt note */}
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 6,
                fontSize: 11.5,
                color: 'var(--sf-text-secondary)',
                backgroundColor: 'rgba(26, 79, 138, 0.04)',
                padding: '8px 10px',
                borderRadius: 'var(--sf-radius)',
                border: '1px solid rgba(26, 79, 138, 0.1)',
              }}
            >
              <Info size={13} color="#1a4f8a" style={{ flexShrink: 0, marginTop: 1 }} />
              <span>
                Tagihan dihitung berdasarkan <strong>kuantitas barang yang diterima baik</strong> saat rekonsiliasi penerimaan (Goods Receipt).
              </span>
            </div>

            {/* Bottom: Remaining payable and quick Pay in Full button */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingTop: 6,
                borderTop: '1px solid var(--sf-border-subtle)',
              }}
            >
              <div>
                <span style={{ fontSize: 11.5, color: 'var(--sf-text-muted)' }}>Sisa Tagihan Belum Lunas:</span>
                <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--sf-primary)', fontFamily: 'monospace' }}>
                  {formatCurrency(selectedOrder.remaining_payable)}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setAmountPaid(String(selectedOrder.remaining_payable))}
                className="sf-btn sf-btn-primary sf-btn--sm"
                title="Isi nominal pembayaran otomatis sesuai sisa tagihan penuh"
              >
                <Check size={13} />
                <span>Bayar Lunas</span>
              </button>
            </div>
          </div>
        )}

        {/* Amount & Payment Method Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
          {/* Nominal */}
          <div className="sf-form-group">
            <label className="sf-form-label sf-form-label-required">
              Nominal Pembayaran (Rp)
            </label>
            <input
              type="number"
              min="1"
              step="any"
              value={amountPaid}
              onChange={(e) => setAmountPaid(e.target.value)}
              placeholder="Contoh: 1500000"
              disabled={submitting || !selectedOrder}
              className="sf-form-input"
              style={{
                borderColor: fieldErrors.amount_paid ? 'var(--sf-error-border)' : undefined,
              }}
            />
            {amountPaid && !isNaN(Number(amountPaid)) && Number(amountPaid) > 0 && (
              <span className="sf-form-help" style={{ color: 'var(--sf-text-secondary)', fontWeight: 500 }}>
                Terbilang: {formatCurrency(Number(amountPaid))}
              </span>
            )}
            {fieldErrors.amount_paid && (
              <span className="sf-form-error">{fieldErrors.amount_paid}</span>
            )}
          </div>

          {/* Payment Method */}
          <div className="sf-form-group">
            <label className="sf-form-label sf-form-label-required">
              Metode Pembayaran
            </label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              disabled={submitting}
              className="sf-form-select"
            >
              <option value="BANK_TRANSFER">Transfer Bank</option>
              <option value="CASH">Tunai (Cash)</option>
              <option value="E_WALLET">Dompet Digital / QRIS</option>
              <option value="GIRO">Cek / Bilyet Giro</option>
            </select>
          </div>
        </div>

        {/* Date & Reference Number Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
          {/* Date */}
          <div className="sf-form-group">
            <label className="sf-form-label sf-form-label-required">
              Tanggal Pembayaran
            </label>
            <input
              type="date"
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              disabled={submitting}
              className="sf-form-input"
              style={{
                borderColor: fieldErrors.payment_date ? 'var(--sf-error-border)' : undefined,
              }}
            />
            {fieldErrors.payment_date && (
              <span className="sf-form-error">{fieldErrors.payment_date}</span>
            )}
          </div>

          {/* Reference Number */}
          <div className="sf-form-group">
            <label className="sf-form-label">
              Nomor Referensi / No. Bukti Transfer
            </label>
            <input
              type="text"
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              placeholder="Contoh: TRF-BCA-20261024-0921"
              disabled={submitting}
              className="sf-form-input"
            />
            <span className="sf-form-help">Nomor transaksi dari struk ATM atau m-Banking</span>
          </div>
        </div>

        {/* Proof File Upload */}
        <div className="sf-form-group">
          <label className="sf-form-label sf-form-label-required">
            Unggah Bukti Pembayaran
          </label>
          <div
            style={{
              border: proofFile
                ? '1px solid #86efac'
                : fieldErrors.proof_file
                ? '1px dashed var(--sf-error-border)'
                : '1px dashed var(--sf-border)',
              borderRadius: 'var(--sf-radius)',
              backgroundColor: proofFile ? '#f0fdf4' : '#fafbfc',
              padding: '14px 16px',
              textAlign: 'center',
              transition: 'background-color 0.12s',
            }}
          >
            {proofFile ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, textAlign: 'left' }}>
                  <div
                    style={{
                      padding: 8,
                      backgroundColor: '#dcfce7',
                      color: '#15803d',
                      borderRadius: 'var(--sf-radius)',
                      display: 'flex',
                    }}
                  >
                    <CreditCard size={18} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: '#14532d', wordBreak: 'break-all' }}>
                      {proofFile.name}
                    </div>
                    <div style={{ fontSize: 11, color: '#166534' }}>
                      {(proofFile.size / 1024).toFixed(1)} KB &bull; Berkas siap diajukan
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setProofFile(null)}
                  disabled={submitting}
                  className="sf-btn sf-btn-ghost sf-btn--sm"
                  title="Ganti berkas bukti"
                  style={{ color: '#b91c1c' }}
                >
                  <X size={15} />
                  <span>Hapus</span>
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                <FileUp size={24} color="#94a3b8" />
                <div>
                  <label className="sf-btn sf-btn--secondary sf-btn--sm" style={{ cursor: 'pointer' }}>
                    <span>Pilih Berkas Bukti</span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,.pdf"
                      onChange={handleFileChange}
                      style={{ display: 'none' }}
                      disabled={submitting}
                    />
                  </label>
                </div>
                <p style={{ margin: 0, fontSize: 11, color: 'var(--sf-text-muted)' }}>
                  Format yang didukung: JPG, PNG, WEBP, atau PDF (Maksimal 5MB). Disimpan secara aman di penyimpanan privat.
                </p>
              </div>
            )}
          </div>
          {fieldErrors.proof_file && (
            <span className="sf-form-error">{fieldErrors.proof_file}</span>
          )}
        </div>

        {/* Notes Textarea */}
        <div className="sf-form-group">
          <label className="sf-form-label">
            Catatan Tambahan (Opsional)
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Tambahkan informasi rekening pengirim atau rincian transaksi bila diperlukan..."
            disabled={submitting}
            className="sf-form-textarea"
          />
        </div>
      </form>
    </Modal>
  );
}

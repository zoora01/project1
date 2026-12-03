import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  Download,
  FileCheck,
  FileText,
  Landmark,
  Receipt,
  UserCheck,
  XCircle,
} from 'lucide-react';
import Modal from '../common/Modal';
import apiClient from '../../lib/apiClient';
import {
  formatCurrency,
  formatDate,
  getPaymentMethodLabel,
  getPaymentStatusInfo,
} from '../../lib/formatters';
import type { Payment } from '../../types/payment';

interface PaymentDetailModalProps {
  payment: Payment | null;
  isOpen: boolean;
  onClose: () => void;
  canVerify: boolean; // Supplier or Admin
  onVerified?: (updatedPayment: Payment) => void;
  onRejected?: (updatedPayment: Payment) => void;
}

export default function PaymentDetailModal({
  payment,
  isOpen,
  onClose,
  canVerify,
  onVerified,
  onRejected,
}: PaymentDetailModalProps) {
  const [rejecting, setRejecting] = useState(false);
  const [showRejectForm, setShowRejectForm] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [downloadingProof, setDownloadingProof] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (!payment) return null;

  const statusInfo = getPaymentStatusInfo(payment.status);
  const hasProof = (payment.proofs?.length ?? 0) > 0;
  const isPending = payment.status === 'PENDING_VERIFICATION';

  // ── Secure download of private proof file ─────────────────────────────────
  async function handleDownloadProof() {
    if (!payment) return;
    setDownloadingProof(true);
    setActionError(null);
    try {
      const res = await apiClient.get(`/payments/${payment.id}/proof`, {
        responseType: 'blob',
      });
      const proofItem = payment.proofs?.[0];
      const filename = proofItem?.file_name || `bukti_pembayaran_${payment.payment_number}.pdf`;
      const blob = new Blob([res.data as BlobPart], {
        type: String(res.headers['content-type'] || 'application/octet-stream'),
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch {
      setActionError('Gagal mengunduh berkas bukti pembayaran.');
    } finally {
      setDownloadingProof(false);
    }
  }

  // ── Approve / Verify ──────────────────────────────────────────────────────
  async function handleVerify() {
    if (!payment) return;
    setVerifying(true);
    setActionError(null);
    try {
      const res = await apiClient.post<{ data: Payment }>(`/payments/${payment.id}/verify`);
      onVerified?.(res.data.data);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      setActionError(e?.response?.data?.message ?? 'Gagal memverifikasi pembayaran.');
    } finally {
      setVerifying(false);
    }
  }

  // ── Reject ────────────────────────────────────────────────────────────────
  async function handleRejectSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!payment) return;
    if (!rejectionReason.trim()) {
      setActionError('Alasan penolakan pembayaran wajib diisi.');
      return;
    }
    setRejecting(true);
    setActionError(null);
    try {
      const res = await apiClient.post<{ data: Payment }>(`/payments/${payment.id}/reject`, {
        rejection_reason: rejectionReason.trim(),
      });
      setShowRejectForm(false);
      setRejectionReason('');
      onRejected?.(res.data.data);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      setActionError(e?.response?.data?.message ?? 'Gagal menolak pembayaran.');
    } finally {
      setRejecting(false);
    }
  }

  const footer = (
    <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
      {canVerify && isPending && !showRejectForm && (
        <>
          <button
            type="button"
            className="sf-btn sf-btn-danger"
            onClick={() => setShowRejectForm(true)}
            disabled={verifying}
          >
            <XCircle size={15} /> Tolak Pembayaran
          </button>
          <button
            type="button"
            className="sf-btn sf-btn-success"
            onClick={handleVerify}
            disabled={verifying}
          >
            <CheckCircle2 size={15} />
            {verifying ? 'Memverifikasi...' : 'Verifikasi Lunas (Setujui)'}
          </button>
        </>
      )}
      <button type="button" className="sf-btn sf-btn-secondary" onClick={onClose}>
        Tutup
      </button>
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Detail Transaksi Pembayaran — ${payment.payment_number}`}
      size="lg"
      footer={footer}
    >
      {/* Status & Amount Header Banner */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          padding: '1.25rem',
          borderRadius: 'var(--sf-radius)',
          background: 'var(--sf-bg)',
          border: '1px solid var(--sf-border-subtle)',
          marginBottom: '1.25rem',
        }}
      >
        <div>
          <span style={{ fontSize: '0.75rem', color: 'var(--sf-text-muted)', textTransform: 'uppercase' }}>
            Nominal yang Dibayarkan
          </span>
          <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--sf-primary)' }}>
            {formatCurrency(payment.amount_paid)}
          </div>
        </div>

        <span className={`sf-badge sf-badge-${statusInfo.variant}`} style={{ fontSize: '0.875rem', padding: '0.35rem 0.75rem' }}>
          {statusInfo.label}
        </span>
      </div>

      {actionError && (
        <div className="sf-alert sf-alert-danger" style={{ marginBottom: '1rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <AlertCircle size={16} /> {actionError}
        </div>
      )}

      {/* Rejection Reason Alert if rejected */}
      {payment.status === 'REJECTED' && payment.rejection_reason && (
        <div
          className="sf-alert sf-alert-danger"
          style={{ marginBottom: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
            <AlertTriangle size={16} /> Pembayaran Ini Telah Ditolak Admin
          </div>
          <p style={{ margin: 0, fontSize: '0.875rem' }}>
            <strong>Alasan Penolakan:</strong> {payment.rejection_reason}
          </p>
        </div>
      )}

      {/* Rejection Form inside Modal */}
      {showRejectForm && (
        <form
          onSubmit={handleRejectSubmit}
          style={{
            background: 'rgba(211, 47, 47, 0.05)',
            border: '1px solid var(--sf-danger)',
            borderRadius: 'var(--sf-radius)',
            padding: '1rem',
            marginBottom: '1.25rem',
          }}
        >
          <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.9375rem', color: 'var(--sf-danger)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <AlertTriangle size={16} /> Form Penolakan Pembayaran
          </h4>
          <p style={{ margin: '0 0 0.75rem', fontSize: '0.8125rem', color: 'var(--sf-text-secondary)' }}>
            Harap masukkan alasan penolakan secara jelas agar restoran dapat memperbaiki atau mengonfirmasi kembali.
          </p>
          <textarea
            className="sf-form-input"
            rows={3}
            placeholder="Contoh: Bukti transfer buram / dana belum masuk ke rekening koran per tanggal 17..."
            value={rejectionReason}
            onChange={(e) => setRejectionReason(e.target.value)}
            required
            style={{ marginBottom: '0.75rem' }}
          />
          <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="sf-btn sf-btn-ghost sf-btn-sm"
              onClick={() => {
                setShowRejectForm(false);
                setRejectionReason('');
              }}
              disabled={rejecting}
            >
              Batal
            </button>
            <button type="submit" className="sf-btn sf-btn-danger sf-btn-sm" disabled={rejecting}>
              {rejecting ? 'Menolak...' : 'Konfirmasi Tolak Pembayaran'}
            </button>
          </div>
        </form>
      )}

      {/* Details Grid */}
      <div className="sf-detail-grid" style={{ marginBottom: '1.25rem' }}>
        <div className="sf-detail-item">
          <span className="sf-detail-label">
            <Receipt size={13} /> Nomor Pembayaran
          </span>
          <span className="sf-detail-value sf-mono" style={{ fontWeight: 600 }}>
            {payment.payment_number}
          </span>
        </div>

        <div className="sf-detail-item">
          <span className="sf-detail-label">
            <FileText size={13} /> Purchase Order
          </span>
          <span className="sf-detail-value sf-mono">{payment.po_number || '—'}</span>
        </div>

        <div className="sf-detail-item">
          <span className="sf-detail-label">
            <Calendar size={13} /> Tanggal Pembayaran
          </span>
          <span className="sf-detail-value">{formatDate(payment.payment_date)}</span>
        </div>

        <div className="sf-detail-item">
          <span className="sf-detail-label">Metode Pembayaran</span>
          <span className="sf-detail-value">{getPaymentMethodLabel(payment.payment_method)}</span>
        </div>

        <div className="sf-detail-item">
          <span className="sf-detail-label">No. Referensi / Transaksi Bank</span>
          <span className="sf-detail-value sf-mono">{payment.reference_number || '—'}</span>
        </div>

        <div className="sf-detail-item">
          <span className="sf-detail-label">
            <Building2 size={13} /> Restoran Pembayar
          </span>
          <span className="sf-detail-value">{payment.restaurant_name || '—'}</span>
        </div>
      </div>

      {/* Rekening Tujuan Pembayaran */}
      <div className="sf-section-header" style={{ marginBottom: '0.5rem' }}>
        <Landmark size={15} /> Rekening Tujuan Pembayaran ({payment.supplier_name || 'CV WIRAGATI UTAMA'})
      </div>
      <div
        style={{
          background: 'var(--sf-bg)',
          border: '1px solid var(--sf-border-subtle)',
          borderRadius: 'var(--sf-radius)',
          padding: '0.875rem 1rem',
          marginBottom: '1.25rem',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '0.75rem',
        }}
      >
        <div>
          <span style={{ fontSize: '0.75rem', color: 'var(--sf-text-muted)' }}>Nama Bank</span>
          <div style={{ fontWeight: 600 }}>{payment.supplier_bank_name || '—'}</div>
        </div>
        <div>
          <span style={{ fontSize: '0.75rem', color: 'var(--sf-text-muted)' }}>Nomor Rekening</span>
          <div style={{ fontWeight: 700, fontFamily: 'monospace', fontSize: '1rem', color: 'var(--sf-primary)' }}>
            {payment.supplier_bank_account_number || '—'}
          </div>
        </div>
        <div>
          <span style={{ fontSize: '0.75rem', color: 'var(--sf-text-muted)' }}>Atas Nama Rekening</span>
          <div style={{ fontWeight: 600 }}>{payment.supplier_bank_account_holder || '—'}</div>
        </div>
      </div>

      {/* Bukti Pembayaran */}
      <div className="sf-section-header" style={{ marginBottom: '0.5rem' }}>
        <FileCheck size={15} /> Bukti Pembayaran (Transfer Receipt)
      </div>
      <div
        style={{
          padding: '1rem',
          borderRadius: 'var(--sf-radius)',
          background: 'var(--sf-bg)',
          border: '1px solid var(--sf-border-subtle)',
          marginBottom: '1.25rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem',
        }}
      >
        {hasProof ? (
          <>
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.875rem' }}>
                {payment.proofs?.[0]?.file_name}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--sf-text-muted)' }}>
                Diupload: {formatDate(payment.proofs?.[0]?.uploaded_at)}
              </div>
            </div>
            <button
              type="button"
              className="sf-btn sf-btn-outline sf-btn-sm"
              onClick={handleDownloadProof}
              disabled={downloadingProof}
            >
              <Download size={14} />
              {downloadingProof ? 'Mengunduh...' : 'Unduh / Lihat Bukti Transfer'}
            </button>
          </>
        ) : (
          <span style={{ fontSize: '0.875rem', color: 'var(--sf-text-muted)', fontStyle: 'italic' }}>
            Tidak ada lampiran berkas bukti pembayaran.
          </span>
        )}
      </div>

      {/* Catatan Pembayaran */}
      {payment.notes && (
        <div style={{ marginBottom: '1.25rem' }}>
          <div className="sf-section-header" style={{ marginBottom: '0.5rem' }}>
            Catatan Pembayaran
          </div>
          <p
            style={{
              color: 'var(--sf-text-secondary)',
              fontSize: '0.875rem',
              background: 'var(--sf-bg)',
              padding: '0.75rem',
              borderRadius: 'var(--sf-radius)',
              border: '1px solid var(--sf-border-subtle)',
              margin: 0,
            }}
          >
            {payment.notes}
          </p>
        </div>
      )}

      {/* Verification Audit Info */}
      {payment.verified_at && (
        <div
          style={{
            fontSize: '0.8125rem',
            color: 'var(--sf-text-muted)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
            paddingTop: '0.5rem',
            borderTop: '1px solid var(--sf-border-subtle)',
          }}
        >
          <UserCheck size={14} />
          {payment.status === 'PAID' ? 'Diverifikasi lunas oleh' : 'Ditolak oleh'}{' '}
          <strong>{payment.verified_by_user_name || 'Admin'}</strong> pada {formatDate(payment.verified_at)}
        </div>
      )}
    </Modal>
  );
}

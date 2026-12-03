import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  FileSpreadsheet,
  FileText,
  MapPin,
  ReceiptText,
  RefreshCw,
  Send,
  Store,
  ThumbsDown,
  ThumbsUp,
  Truck,
  XCircle,
} from 'lucide-react';
import Modal from '../common/Modal';
import Button from '../common/Button';
import CommodityImage from '../catalog/CommodityImage';
import apiClient from '../../lib/apiClient';
import { downloadExportFile } from '../../lib/exportUtils';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatQuantity,
  getPOStatusInfo,
} from '../../lib/formatters';
import type { PurchaseOrder } from '../../types/order';

interface Props {
  order: PurchaseOrder | null;
  isOpen: boolean;
  onClose: () => void;
  onOrderUpdated?: () => void;
  onReorder?: (poId: number) => void;
  userRole?: 'ADMIN' | 'RESTAURANT' | string;
}

export default function PurchaseOrderDetailModal({
  order,
  isOpen,
  onClose,
  onOrderUpdated,
  onReorder,
  userRole = 'RESTAURANT',
}: Props) {
  const navigate = useNavigate();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [showCancelPrompt, setShowCancelPrompt] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  // Confirmation & Rejection states
  const [isProcessingDecision, setIsProcessingDecision] = useState(false);
  const [showConfirmPrompt, setShowConfirmPrompt] = useState(false);
  const [supplierConfirmNotes, setSupplierConfirmNotes] = useState('');
  const [showRejectPrompt, setShowRejectPrompt] = useState(false);
  const [supplierRejectReason, setSupplierRejectReason] = useState('');

  // Shipping states for Admin
  const [showShipPrompt, setShowShipPrompt] = useState(false);
  const [shippingDate, setShippingDate] = useState(new Date().toISOString().split('T')[0]);
  const [driverName, setDriverName] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [shippingNotes, setShippingNotes] = useState('');
  const [isShipping, setIsShipping] = useState(false);

  // Approved quantities per item for Admin review (keyed by item id)
  const [approvedQuantities, setApprovedQuantities] = useState<Record<number, number>>({});

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Export states
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [isDownloadingExcel, setIsDownloadingExcel] = useState(false);

  useEffect(() => {
    if (order?.items) {
      const map: Record<number, number> = {};
      order.items.forEach((item) => {
        if (item.id) {
          if (item.confirmed_quantity !== null && item.confirmed_quantity !== undefined) {
            map[item.id] = item.confirmed_quantity;
          } else if (order.status === 'SUBMITTED' && item.available_stock !== undefined) {
            // Auto-fill MIN(ordered_quantity, available_stock) for Admin review
            map[item.id] = Math.max(0, Math.min(item.ordered_quantity, item.available_stock));
          } else {
            map[item.id] = item.ordered_quantity;
          }
        }
      });
      setApprovedQuantities(map);
    }
  }, [order]);

  if (!order) return null;

  const statusInfo = getPOStatusInfo(order.status);
  const isDraft = order.status === 'DRAFT';
  const isSubmitted = order.status === 'SUBMITTED';
  const isConfirmed = order.status === 'CONFIRMED';
  const isShipped = order.status === 'SHIPPED';
  const isRejected = order.status === 'REJECTED';

  const isRestaurant = userRole === 'RESTAURANT';
  const isAdmin = userRole === 'ADMIN';

  // Restaurant & Admin cancellation actions
  const canRestaurantCancel = (isDraft || isSubmitted) && isRestaurant;
  const canAdminCancel = isConfirmed && isAdmin;
  const canCancel = canRestaurantCancel || canAdminCancel;
  const canSubmit = isDraft && isRestaurant;

  // Admin confirmation/rejection actions & shipping actions
  const canAdminDecide = isSubmitted && isAdmin;
  const canShip = isConfirmed && isAdmin;

  const handleQtyChange = (itemId: number, val: string) => {
    const num = parseFloat(val);
    if (!isNaN(num)) {
      setApprovedQuantities((prev) => ({
        ...prev,
        [itemId]: Math.max(0, num),
      }));
    } else if (val === '') {
      setApprovedQuantities((prev) => ({
        ...prev,
        [itemId]: 0,
      }));
    }
  };

  const confirmedSubtotal = order.items
    ? order.items.reduce((sum, item) => {
        const q =
          isSubmitted && isAdmin
            ? approvedQuantities[item.id!] ?? item.ordered_quantity
            : item.confirmed_quantity ?? item.ordered_quantity;
        return sum + (q || 0) * item.unit_price_at_order;
      }, 0)
    : 0;

  const isPartialApproval =
    isSubmitted && isAdmin
      ? confirmedSubtotal < (order.subtotal_amount || 0)
      : order.confirmation?.confirmation_type === 'PARTIAL_APPROVAL';

  const handleSubmitDraft = async () => {
    try {
      setIsSubmitting(true);
      setErrorMessage(null);
      setSuccessMessage(null);
      const res = await apiClient.post(`/purchase-orders/${order.id}/submit`);
      setSuccessMessage(res.data.message || 'Purchase Order berhasil dikirim.');
      if (onOrderUpdated) {
        onOrderUpdated();
      }
    } catch (err: any) {
      setErrorMessage(err.response?.data?.message || 'Gagal mengirim Purchase Order.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (canAdminCancel && !cancelReason.trim()) {
      setErrorMessage('Alasan pembatalan pesanan terkonfirmasi wajib diisi.');
      return;
    }

    try {
      setIsCancelling(true);
      setErrorMessage(null);
      setSuccessMessage(null);
      const res = await apiClient.post(`/purchase-orders/${order.id}/cancel`, {
        reason: cancelReason.trim() || undefined,
      });
      setSuccessMessage(res.data.message || 'Purchase Order berhasil dibatalkan.');
      setShowCancelPrompt(false);
      setCancelReason('');
      if (onOrderUpdated) {
        onOrderUpdated();
      }
    } catch (err: any) {
      setErrorMessage(err.response?.data?.message || 'Gagal membatalkan Purchase Order.');
    } finally {
      setIsCancelling(false);
    }
  };

  const handleShipOrder = async () => {
    try {
      setIsShipping(true);
      setErrorMessage(null);
      setSuccessMessage(null);
      const res = await apiClient.post(`/purchase-orders/${order.id}/ship`, {
        shipping_date: shippingDate || undefined,
        driver_name: driverName.trim() || undefined,
        vehicle_number: vehicleNumber.trim() || undefined,
        notes: shippingNotes.trim() || undefined,
      });
      setSuccessMessage(res.data.message || 'Pesanan berhasil diproses untuk pengiriman.');
      setShowShipPrompt(false);
      if (onOrderUpdated) {
        onOrderUpdated();
      }
    } catch (err: any) {
      setErrorMessage(err.response?.data?.message || 'Gagal memproses pengiriman pesanan.');
    } finally {
      setIsShipping(false);
    }
  };

  const handleOpenConfirmPrompt = () => {
    setErrorMessage(null);
    for (const item of order.items || []) {
      const q = approvedQuantities[item.id!] ?? item.ordered_quantity;
      if (isNaN(q) || q < 0) {
        setErrorMessage(`Kuantitas disetujui untuk '${item.item_name_snapshot}' tidak valid.`);
        return;
      }
      if (q > item.ordered_quantity) {
        setErrorMessage(
          `Kuantitas disetujui (${q} ${item.unit}) tidak boleh melebihi kuantitas diminta (${item.ordered_quantity} ${item.unit}) untuk komoditas '${item.item_name_snapshot}'.`
        );
        return;
      }
      if (item.available_stock !== undefined && q > item.available_stock) {
        setErrorMessage(
          `Kuantitas disetujui (${q} ${item.unit}) melebihi stok gudang saat ini (${item.available_stock} ${item.unit}) untuk komoditas '${item.item_name_snapshot}'.`
        );
        return;
      }
    }
    setShowConfirmPrompt(true);
    setShowRejectPrompt(false);
  };

  const handleSupplierConfirmOrder = async () => {
    try {
      setIsProcessingDecision(true);
      setErrorMessage(null);
      setSuccessMessage(null);

      const itemsPayload = (order.items || []).map((item) => ({
        id: item.id,
        confirmed_quantity: approvedQuantities[item.id!] ?? item.ordered_quantity,
      }));

      const res = await apiClient.post(`/purchase-orders/${order.id}/confirm`, {
        notes: supplierConfirmNotes.trim() || undefined,
        items: itemsPayload,
      });

      setSuccessMessage(res.data.message || 'Purchase Order berhasil dikonfirmasi.');
      setShowConfirmPrompt(false);
      setSupplierConfirmNotes('');
      if (onOrderUpdated) {
        onOrderUpdated();
      }
    } catch (err: any) {
      if (err.response?.data?.errors) {
        const msgs = Object.values(err.response.data.errors).flat().join(' ');
        setErrorMessage(msgs);
      } else {
        setErrorMessage(err.response?.data?.message || 'Gagal mengonfirmasi Purchase Order.');
      }
    } finally {
      setIsProcessingDecision(false);
    }
  };

  const handleSupplierRejectOrder = async () => {
    if (!supplierRejectReason.trim()) {
      setErrorMessage('Alasan penolakan pesanan wajib diisi.');
      return;
    }

    try {
      setIsProcessingDecision(true);
      setErrorMessage(null);
      setSuccessMessage(null);
      const res = await apiClient.post(`/purchase-orders/${order.id}/reject`, {
        reason: supplierRejectReason.trim(),
      });
      setSuccessMessage(res.data.message || 'Purchase Order telah ditolak.');
      setShowRejectPrompt(false);
      setSupplierRejectReason('');
      if (onOrderUpdated) {
        onOrderUpdated();
      }
    } catch (err: any) {
      setErrorMessage(err.response?.data?.message || 'Gagal menolak Purchase Order.');
    } finally {
      setIsProcessingDecision(false);
    }
  };

  const handleDownloadPdf = async () => {
    try {
      setIsDownloadingPdf(true);
      setErrorMessage(null);
      await downloadExportFile(
        `/purchase-orders/${order.id}/pdf`,
        `PO-${order.po_number}.pdf`
      );
    } catch (err: any) {
      setErrorMessage(err.response?.data?.message || 'Gagal mengunduh dokumen PDF Purchase Order.');
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleDownloadExcel = async () => {
    try {
      setIsDownloadingExcel(true);
      setErrorMessage(null);
      await downloadExportFile(
        `/purchase-orders/${order.id}/excel`,
        `PO-${order.po_number}.xlsx`
      );
    } catch (err: any) {
      setErrorMessage(err.response?.data?.message || 'Gagal mengunduh dokumen Excel Purchase Order.');
    } finally {
      setIsDownloadingExcel(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Detail Purchase Order: ${order.po_number}`}
      size="lg"
      footer={
        <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center' }}>
          <div>
            {/* Cancel Button (Restaurant: DRAFT/SUBMITTED, Admin: CONFIRMED) */}
            {canCancel && !showCancelPrompt && !showShipPrompt && !showConfirmPrompt && !showRejectPrompt && (
              <button
                type="button"
                className="sf-btn sf-btn--secondary sf-btn--sm"
                onClick={() => setShowCancelPrompt(true)}
                disabled={isSubmitting || isCancelling || isShipping}
                style={{ color: '#b91c1c' }}
              >
                <XCircle size={14} />
                Batalkan PO
              </button>
            )}

            {/* Admin Reject Button */}
            {canAdminDecide && !showConfirmPrompt && !showRejectPrompt && !showShipPrompt && (
              <button
                type="button"
                className="sf-btn sf-btn--secondary sf-btn--sm"
                onClick={() => {
                  setShowRejectPrompt(true);
                  setShowConfirmPrompt(false);
                }}
                disabled={isProcessingDecision}
                style={{ color: '#b91c1c' }}
              >
                <ThumbsDown size={14} />
                Tolak Pesanan
              </button>
            )}
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            {isRestaurant && onReorder && (
              <Button
                variant="secondary"
                size="sm"
                icon={<RefreshCw size={14} />}
                onClick={() => onReorder(order.id)}
                disabled={isSubmitting || isCancelling}
              >
                Pesan Ulang
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={onClose}
              disabled={isSubmitting || isCancelling || isProcessingDecision || isShipping}
            >
              Tutup
            </Button>

            {/* Restaurant Submit Draft */}
            {canSubmit && (
              <Button
                variant="primary"
                size="sm"
                icon={<Send size={15} />}
                loading={isSubmitting}
                loadingText="Memproses..."
                onClick={handleSubmitDraft}
                disabled={isCancelling}
              >
                Kirim Pesanan
              </Button>
            )}

            {/* Admin Confirm Button */}
            {canAdminDecide && !showConfirmPrompt && !showRejectPrompt && (
              <button
                type="button"
                className="sf-btn sf-btn-primary"
                onClick={handleOpenConfirmPrompt}
                disabled={isProcessingDecision}
                style={{ backgroundColor: '#15803d', borderColor: '#166534' }}
              >
                <ThumbsUp size={15} />
                Konfirmasi Pesanan
              </button>
            )}

            {/* Admin Ship Order Button */}
            {canShip && !showShipPrompt && !showCancelPrompt && (
              <button
                type="button"
                className="sf-btn sf-btn-primary"
                onClick={() => setShowShipPrompt(true)}
                disabled={isShipping}
                style={{ backgroundColor: '#2563eb', borderColor: '#1d4ed8' }}
              >
                <Truck size={15} />
                Kirim Pesanan
              </button>
            )}
          </div>
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Messages */}
        {errorMessage && (
          <div className="sf-alert-card" style={{ borderColor: '#fecaca', backgroundColor: '#fef2f2' }}>
            <AlertTriangle size={16} color="#b91c1c" />
            <div style={{ fontSize: 13, color: '#b91c1c' }}>{errorMessage}</div>
          </div>
        )}

        {successMessage && (
          <div className="sf-alert-card" style={{ borderColor: '#bbf7d0', backgroundColor: '#f0fdf4' }}>
            <CheckCircle2 size={16} color="#15803d" />
            <div style={{ fontSize: 13, color: '#15803d' }}>{successMessage}</div>
          </div>
        )}

        {/* Admin Decision Box: Confirm Order Prompt */}
        {showConfirmPrompt && (
          <div
            style={{
              padding: 14,
              backgroundColor: '#f0fdf4',
              border: '1px solid #bbf7d0',
              borderRadius: 6,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ fontWeight: 600, fontSize: 13, color: '#166534', display: 'flex', alignItems: 'center', gap: 6 }}>
              <ThumbsUp size={16} />
              Konfirmasi Persetujuan Pesanan Pembelian
            </div>
            <p style={{ fontSize: 12.5, color: '#14532d', margin: 0 }}>
              Dengan menyetujui pesanan ini, status PO akan menjadi <strong>CONFIRMED</strong> dan stok produk di gudang akan <strong>otomatis berkurang</strong> sebesar kuantitas yang disetujui ({formatCurrency(confirmedSubtotal)}).
            </p>
            {isPartialApproval && (
              <div style={{ fontSize: 12, color: '#b45309', backgroundColor: '#fffbeb', padding: '6px 10px', borderRadius: 4, border: '1px solid #fde68a' }}>
                ⚠️ Catatan: Anda menyetujui pesanan ini dengan kuantitas sebagian (Total Baru: {formatCurrency(confirmedSubtotal)} dari semula {formatCurrency(order.total_amount)}).
              </div>
            )}
            <div>
              <label style={{ fontSize: 11.5, fontWeight: 600, color: '#14532d', display: 'block', marginBottom: 4 }}>
                Catatan Tambahan untuk Restoran (Opsional):
              </label>
              <input
                type="text"
                className="sf-form-input"
                placeholder="Contoh: Pesanan telah diterima dan armada siap kirim tepat waktu"
                value={supplierConfirmNotes}
                onChange={(e) => setSupplierConfirmNotes(e.target.value)}
                disabled={isProcessingDecision}
              />
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 4 }}>
              <button
                type="button"
                className="sf-btn sf-btn--secondary sf-btn--sm"
                onClick={() => setShowConfirmPrompt(false)}
                disabled={isProcessingDecision}
              >
                Batal
              </button>
              <button
                type="button"
                className="sf-btn sf-btn--sm"
                style={{ backgroundColor: '#15803d', color: '#fff', borderColor: '#166534' }}
                onClick={handleSupplierConfirmOrder}
                disabled={isProcessingDecision}
              >
                {isProcessingDecision ? 'Memproses...' : 'Ya, Konfirmasi & Potong Stok'}
              </button>
            </div>
          </div>
        )}

        {/* Admin Shipment Box: Ship Order Prompt */}
        {showShipPrompt && (
          <div
            style={{
              padding: 14,
              backgroundColor: '#eff6ff',
              border: '1px solid #bfdbfe',
              borderRadius: 6,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ fontWeight: 600, fontSize: 13, color: '#1e40af', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Truck size={16} />
              Proses Pengiriman & Penerbitan Surat Jalan
            </div>
            <p style={{ fontSize: 12.5, color: '#1e3a8a', margin: 0 }}>
              Pesanan berstatus <strong>CONFIRMED</strong> akan dikirimkan ke restoran pemesan. Sistem akan menerbitkan nomor <strong>Surat Jalan (SJ)</strong> resmi secara otomatis. Stok gudang tidak akan berubah karena telah dipotong saat konfirmasi.
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
              <div>
                <label style={{ fontSize: 11.5, fontWeight: 600, color: '#1e3a8a', display: 'block', marginBottom: 4 }}>
                  Tanggal Pengiriman:
                </label>
                <input
                  type="date"
                  className="sf-form-input"
                  value={shippingDate}
                  onChange={(e) => setShippingDate(e.target.value)}
                  disabled={isShipping}
                />
              </div>

              <div>
                <label style={{ fontSize: 11.5, fontWeight: 600, color: '#1e3a8a', display: 'block', marginBottom: 4 }}>
                  Nama Pengemudi / Kurir (Opsional):
                </label>
                <input
                  type="text"
                  className="sf-form-input"
                  placeholder="Contoh: Budi Santoso / Armada 01"
                  value={driverName}
                  onChange={(e) => setDriverName(e.target.value)}
                  disabled={isShipping}
                />
              </div>

              <div>
                <label style={{ fontSize: 11.5, fontWeight: 600, color: '#1e3a8a', display: 'block', marginBottom: 4 }}>
                  No. Plat Kendaraan (Opsional):
                </label>
                <input
                  type="text"
                  className="sf-form-input"
                  placeholder="Contoh: B 1234 ABC"
                  value={vehicleNumber}
                  onChange={(e) => setVehicleNumber(e.target.value)}
                  disabled={isShipping}
                />
              </div>
            </div>

            <div>
              <label style={{ fontSize: 11.5, fontWeight: 600, color: '#1e3a8a', display: 'block', marginBottom: 4 }}>
                Catatan Pengiriman (Opsional):
              </label>
              <input
                type="text"
                className="sf-form-input"
                placeholder="Contoh: Dikirim pagi hari via armada berpendingin"
                value={shippingNotes}
                onChange={(e) => setShippingNotes(e.target.value)}
                disabled={isShipping}
              />
            </div>

            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 4 }}>
              <button
                type="button"
                className="sf-btn sf-btn--secondary sf-btn--sm"
                onClick={() => setShowShipPrompt(false)}
                disabled={isShipping}
              >
                Batal
              </button>
              <button
                type="button"
                className="sf-btn sf-btn--sm"
                style={{ backgroundColor: '#2563eb', color: '#fff', borderColor: '#1d4ed8' }}
                onClick={handleShipOrder}
                disabled={isShipping}
              >
                {isShipping ? 'Menerbitkan SJ...' : 'Kirim & Terbitkan Surat Jalan'}
              </button>
            </div>
          </div>
        )}

        {/* Admin Decision Box: Reject Order Prompt */}
        {showRejectPrompt && (
          <div
            style={{
              padding: 14,
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: 6,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ fontWeight: 600, fontSize: 13, color: '#991b1b', display: 'flex', alignItems: 'center', gap: 6 }}>
              <AlertTriangle size={16} />
              Konfirmasi Penolakan Pesanan Pembelian
            </div>
            <p style={{ fontSize: 12.5, color: '#7f1d1d', margin: 0 }}>
              Apakah Anda yakin ingin menolak pesanan ini? Status PO akan berubah menjadi <strong>REJECTED</strong> dan stok gudang tidak akan berubah.
            </p>
            <div>
              <label style={{ fontSize: 11.5, fontWeight: 600, color: '#7f1d1d', display: 'block', marginBottom: 4 }}>
                Alasan Penolakan Pesanan (Wajib Diisi):
              </label>
              <textarea
                className="sf-form-textarea"
                rows={2}
                placeholder="Contoh: Stok sedang kosong akibat gagal panen, atau kapasitas pengiriman hari ini telah penuh."
                value={supplierRejectReason}
                onChange={(e) => setSupplierRejectReason(e.target.value)}
                disabled={isProcessingDecision}
                required
              />
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 4 }}>
              <button
                type="button"
                className="sf-btn sf-btn--secondary sf-btn--sm"
                onClick={() => setShowRejectPrompt(false)}
                disabled={isProcessingDecision}
              >
                Batal
              </button>
              <button
                type="button"
                className="sf-btn sf-btn--sm"
                style={{ backgroundColor: '#dc2626', color: '#fff', borderColor: '#b91c1c' }}
                onClick={handleSupplierRejectOrder}
                disabled={isProcessingDecision}
              >
                {isProcessingDecision ? 'Memproses...' : 'Tolak Pesanan Ini'}
              </button>
            </div>
          </div>
        )}

        {/* Cancellation confirmation box for Restaurant / Admin */}
        {showCancelPrompt && (
          <div
            style={{
              padding: 14,
              backgroundColor: '#fffbeb',
              border: '1px solid #fde68a',
              borderRadius: 6,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ fontWeight: 600, fontSize: 13, color: '#92400e', display: 'flex', alignItems: 'center', gap: 6 }}>
              <AlertTriangle size={15} />
              Konfirmasi Pembatalan Purchase Order
            </div>
            <p style={{ fontSize: 12.5, color: '#78350f', margin: 0 }}>
              {canAdminCancel
                ? 'Apakah Anda yakin ingin membatalkan pesanan terkonfirmasi ini? Stok produk yang sebelumnya telah dipotong akan otomatis dikembalikan ke gudang secara utuh.'
                : 'Apakah Anda yakin ingin membatalkan PO ini? Pesanan yang dibatalkan tidak dapat diproses lebih lanjut.'}
            </p>
            <div>
              <label style={{ fontSize: 11.5, fontWeight: 600, color: '#78350f', display: 'block', marginBottom: 4 }}>
                {canAdminCancel ? 'Alasan Pembatalan (Wajib Diisi):' : 'Alasan Pembatalan (Opsional):'}
              </label>
              <input
                type="text"
                className="sf-form-input"
                placeholder={canAdminCancel ? 'Contoh: Permintaan pembatalan restoran / kendala suplai armada' : 'Contoh: Perubahan rencana menu atau kebutuhan operasional'}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                disabled={isCancelling}
                required={canAdminCancel}
              />
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 4 }}>
              <button
                type="button"
                className="sf-btn sf-btn--secondary sf-btn--sm"
                onClick={() => setShowCancelPrompt(false)}
                disabled={isCancelling}
              >
                Batal
              </button>
              <button
                type="button"
                className="sf-btn sf-btn--sm"
                style={{ backgroundColor: '#dc2626', color: '#fff', borderColor: '#b91c1c' }}
                onClick={handleConfirmCancel}
                disabled={isCancelling}
              >
                {isCancelling ? 'Memproses...' : canAdminCancel ? 'Ya, Batalkan & Kembalikan Stok' : 'Ya, Batalkan PO'}
              </button>
            </div>
          </div>
        )}

        {/* Export Document Toolbar */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '10px 14px',
            backgroundColor: '#f8fafc',
            borderRadius: 6,
            border: '1px solid #e2e8f0',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 600, color: '#334155', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Download size={15} color="#0284c7" />
            <span>Unduh Dokumen Purchase Order:</span>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="sf-btn sf-btn--secondary sf-btn--sm"
              onClick={handleDownloadPdf}
              disabled={isDownloadingPdf || isDownloadingExcel}
              style={{ fontSize: 12, padding: '4px 10px', backgroundColor: '#ffffff' }}
              title="Unduh Purchase Order resmi dalam format PDF siap cetak"
            >
              {isDownloadingPdf ? (
                <>
                  <span className="sf-btn-spinner" />
                  Mengunduh PDF...
                </>
              ) : (
                <>
                  <FileText size={13} color="#dc2626" />
                  Unduh PDF
                </>
              )}
            </button>

            <button
              type="button"
              className="sf-btn sf-btn--secondary sf-btn--sm"
              onClick={handleDownloadExcel}
              disabled={isDownloadingPdf || isDownloadingExcel}
              style={{ fontSize: 12, padding: '4px 10px', backgroundColor: '#ffffff' }}
              title="Unduh detail data Purchase Order dalam format spreadsheet Excel"
            >
              {isDownloadingExcel ? (
                <>
                  <span className="sf-btn-spinner" />
                  Mengunduh Excel...
                </>
              ) : (
                <>
                  <FileSpreadsheet size={13} color="#16a34a" />
                  Unduh Excel
                </>
              )}
            </button>
          </div>
        </div>

        {/* Header Summary Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: 12,
            backgroundColor: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: 6,
            padding: 14,
          }}
        >
          <div>
            <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>
              Status Pesanan
            </div>
            <div style={{ marginTop: 4 }}>
              <span className={`sf-badge sf-badge--${statusInfo.variant}`}>{statusInfo.label}</span>
            </div>
          </div>

          <div>
            <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>
              Restoran Pemesan
            </div>
            <div style={{ fontSize: 13, fontWeight: 600, color: '#1e293b', marginTop: 4, display: 'flex', alignItems: 'center', gap: 5 }}>
              <Store size={14} color="#64748b" />
              {order.restaurant_name || `Restoran #${order.restaurant_id}`}
            </div>
          </div>

          <div>
            <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>
              Pemasok (CV WIRAGATI UTAMA)
            </div>
            <div style={{ fontSize: 13, fontWeight: 600, color: '#1e293b', marginTop: 4, display: 'flex', alignItems: 'center', gap: 5 }}>
              <Building2 size={14} color="#64748b" />
              {order.supplier_name || 'CV WIRAGATI UTAMA'}
            </div>
          </div>

          <div>
            <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>
              Tanggal Dipesan
            </div>
            <div style={{ fontSize: 13, color: '#334155', marginTop: 4, display: 'flex', alignItems: 'center', gap: 5 }}>
              <Clock size={14} color="#64748b" />
              {formatDate(order.order_date)}
            </div>
          </div>

          <div>
            <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>
              Estimasi Pengiriman
            </div>
            <div style={{ fontSize: 13, fontWeight: 600, color: '#0369a1', marginTop: 4, display: 'flex', alignItems: 'center', gap: 5 }}>
              <Calendar size={14} color="#0369a1" />
              {formatDate(order.expected_delivery_date)}
            </div>
          </div>
        </div>

        {/* Order Confirmation Banner if CONFIRMED */}
        {isConfirmed && order.confirmation && (
          <div
            style={{
              padding: 12,
              backgroundColor: '#f0fdf4',
              border: '1px solid #bbf7d0',
              borderRadius: 6,
              fontSize: 12.5,
              color: '#166534',
            }}
          >
            <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
              <CheckCircle2 size={15} color="#15803d" />
              Pesanan Telah Dikonfirmasi Admin ({formatDateTime(order.confirmation.confirmation_date)})
              {order.confirmation.confirmation_type === 'PARTIAL_APPROVAL' && (
                <span className="sf-badge sf-badge--warning" style={{ fontSize: 11, marginLeft: 6 }}>
                  Persetujuan Sebagian
                </span>
              )}
            </div>
            {order.confirmation.notes && (
              <div style={{ marginTop: 4, color: '#14532d' }}>
                <strong>Catatan Admin:</strong> {order.confirmation.notes}
              </div>
            )}
          </div>
        )}

        {/* Surat Jalan Banner if SHIPPED */}
        {(isShipped || (order.shipments && order.shipments.length > 0)) && (
          <div
            style={{
              padding: 14,
              backgroundColor: '#eff6ff',
              border: '1px solid #bfdbfe',
              borderRadius: 6,
              fontSize: 12.5,
              color: '#1e40af',
            }}
          >
            <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8, fontSize: 13.5 }}>
              <Truck size={17} color="#2563eb" />
              Informasi Pengiriman & Surat Jalan (Delivery Order)
              <span className="sf-badge sf-badge--primary" style={{ fontSize: 11, marginLeft: 6 }}>
                DALAM PENGIRIMAN
              </span>
            </div>

            {order.shipments && order.shipments.length > 0 ? (
              order.shipments.map((s, idx) => (
                <div
                  key={s.id || idx}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                    gap: 10,
                    marginTop: idx > 0 ? 10 : 0,
                    backgroundColor: '#ffffff',
                    padding: 10,
                    borderRadius: 4,
                    border: '1px solid #dbeafe',
                  }}
                >
                  <div>
                    <span style={{ fontSize: 11, color: '#64748b', display: 'block', textTransform: 'uppercase' }}>No. Surat Jalan</span>
                    <strong style={{ fontSize: 13, color: '#1e3a8a' }}>{s.shipment_number}</strong>
                  </div>
                  <div>
                    <span style={{ fontSize: 11, color: '#64748b', display: 'block', textTransform: 'uppercase' }}>Tanggal Kirim</span>
                    <span style={{ fontSize: 12.5, color: '#334155' }}>{formatDateTime(s.shipping_date)}</span>
                  </div>
                  <div>
                    <span style={{ fontSize: 11, color: '#64748b', display: 'block', textTransform: 'uppercase' }}>Pengemudi / Kurir</span>
                    <span style={{ fontSize: 12.5, color: '#334155' }}>{s.driver_name || s.courier_name || '-'}</span>
                  </div>
                  <div>
                    <span style={{ fontSize: 11, color: '#64748b', display: 'block', textTransform: 'uppercase' }}>No. Plat Kendaraan</span>
                    <span style={{ fontSize: 12.5, color: '#334155' }}>{s.vehicle_number || '-'}</span>
                  </div>
                  {s.shipping_notes && (
                    <div style={{ gridColumn: '1 / -1', marginTop: 4 }}>
                      <span style={{ fontSize: 11, color: '#64748b', display: 'block', textTransform: 'uppercase' }}>Catatan Pengiriman</span>
                      <span style={{ fontSize: 12, color: '#334155' }}>{s.shipping_notes}</span>
                    </div>
                  )}
                </div>
              ))
            ) : (
              <div style={{ color: '#1e40af' }}>
                Pesanan sedang dalam proses pengiriman ke alamat tujuan restoran.
              </div>
            )}

            {isRestaurant && isShipped && (
              <div style={{ marginTop: 12, display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="sf-btn sf-btn--primary sf-btn--sm"
                  onClick={() => {
                    onClose();
                    navigate('/goods-receipts');
                  }}
                  style={{ display: 'flex', alignItems: 'center', gap: 6, backgroundColor: '#0284c7', borderColor: '#0369a1' }}
                >
                  <ReceiptText size={14} />
                  Catat Penerimaan Barang
                </button>
              </div>
            )}
          </div>
        )}

        {/* Goods Receipt Banner if RECEIVED */}
        {order.status === 'RECEIVED' && (
          <div
            style={{
              padding: 12,
              backgroundColor: '#f0fdf4',
              border: '1px solid #bbf7d0',
              borderRadius: 6,
              fontSize: 12.5,
              color: '#166534',
            }}
          >
            <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
              <CheckCircle2 size={16} color="#15803d" />
              Barang Telah Diterima oleh Restoran
            </div>
            <div style={{ marginTop: 4, color: '#14532d' }}>
              Pesanan ini telah diverifikasi dan diterima fisiknya oleh restoran. Rincian penerimaan dan rekonsiliasi kuantitas dapat dilihat di menu <strong>Penerimaan Barang</strong>.
            </div>
            {isRestaurant && (
              <div style={{ marginTop: 10, display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="sf-btn sf-btn--primary sf-btn--sm"
                  onClick={() => {
                    onClose();
                    navigate('/payments');
                  }}
                  style={{ display: 'flex', alignItems: 'center', gap: 6, backgroundColor: '#15803d', borderColor: '#166534' }}
                >
                  <CreditCard size={14} />
                  Bayar Pesanan Ini
                </button>
              </div>
            )}
          </div>
        )}

        {/* Completed & Paid Banner if COMPLETED */}
        {order.status === 'COMPLETED' && (
          <div
            style={{
              padding: 12,
              backgroundColor: '#f0fdf4',
              border: '1px solid #86efac',
              borderRadius: 6,
              fontSize: 12.5,
              color: '#14532d',
            }}
          >
            <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
              <CheckCircle2 size={16} color="#15803d" />
              Pesanan Selesai & Lunas Terbayar
            </div>
            <div style={{ marginTop: 4, color: '#166534' }}>
              Seluruh komoditas telah diterima dengan baik dan pembayaran telah diverifikasi lunas oleh Admin. Transaksi ini telah rampung.
            </div>
          </div>
        )}

        {/* Order Rejection Banner if REJECTED */}
        {isRejected && (
          <div
            style={{
              padding: 12,
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: 6,
              fontSize: 12.5,
              color: '#991b1b',
            }}
          >
            <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
              <XCircle size={15} color="#dc2626" />
              Pesanan Ditolak oleh Admin
            </div>
            <div style={{ marginTop: 4 }}>
              <strong>Alasan Penolakan:</strong> {order.rejection_reason || order.confirmation?.notes || 'Tidak disertakan alasan.'}
            </div>
          </div>
        )}

        {/* Destination & Notes */}
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 6, padding: 14 }}>
          <div style={{ fontSize: 11.5, fontWeight: 600, color: '#475569', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
            <MapPin size={14} color="#0284c7" />
            Alamat Tujuan Pengiriman:
          </div>
          <div style={{ fontSize: 13, color: '#1e293b', lineHeight: 1.5 }}>
            {order.delivery_address || 'Alamat restoran pemesan'}
          </div>
          {order.notes && (
            <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px dashed #e2e8f0', fontSize: 12.5, color: '#475569' }}>
              <strong>Instruksi Pengiriman / Catatan:</strong> {order.notes}
            </div>
          )}
        </div>

        {/* Items Table */}
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: '#334155', display: 'flex', alignItems: 'center', gap: 6 }}>
              <FileText size={15} color="#475569" />
              Daftar Komoditas Dipesan ({order.items?.length || 0} Item)
            </div>
            {isAdmin && isSubmitted && (
              <span style={{ fontSize: 11.5, color: '#0369a1', fontStyle: 'italic' }}>
                * Admin dapat menyesuaikan kuantitas yang disetujui (0 s/d qty diminta).
              </span>
            )}
          </div>

          <div className="sf-table-card">
            <div className="sf-table-wrapper">
              <table className="sf-table">
                <thead>
                  <tr>
                    <th style={{ width: 36, textAlign: 'center' }}>No</th>
                    <th style={{ width: 56, textAlign: 'center' }}>Foto</th>
                    <th style={{ width: 85 }}>SKU</th>
                    <th>Nama Komoditas</th>
                    <th style={{ textAlign: 'right' }}>Harga Satuan</th>
                    {isAdmin && isSubmitted && (
                      <th style={{ textAlign: 'center', width: 110 }}>Stok Gudang</th>
                    )}
                    <th style={{ textAlign: 'center', width: 105 }}>Qty Diminta</th>
                    {(isAdmin && isSubmitted) || isConfirmed || isShipped ? (
                      <th style={{ textAlign: 'center', width: 120 }}>{isShipped ? 'Qty Dikirim' : 'Qty Disetujui'}</th>
                    ) : null}
                    <th style={{ textAlign: 'center', width: 70 }}>Satuan</th>
                    <th style={{ textAlign: 'right' }}>Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items && order.items.length > 0 ? (
                    order.items.map((item, idx) => {
                      const isKg = item.unit?.toLowerCase().includes('kg');
                      const step = isKg ? 0.5 : 1;
                      const currentApproved =
                        isSubmitted && isAdmin
                          ? approvedQuantities[item.id!] ?? item.ordered_quantity
                          : item.confirmed_quantity ?? item.ordered_quantity;
                      const itemSubtotal = (currentApproved || 0) * item.unit_price_at_order;
                      const exceedsStock =
                        item.available_stock !== undefined &&
                        currentApproved > item.available_stock;

                      return (
                        <tr key={item.id || idx}>
                          <td style={{ textAlign: 'center', color: '#64748b', fontSize: 12 }}>{idx + 1}</td>
                          <td style={{ textAlign: 'center', padding: '6px 8px' }}>
                            <CommodityImage
                              src={item.image_url}
                              alt={item.item_name_snapshot}
                              categorySlug={item.category_slug}
                              categoryName={item.category_name}
                              size={48}
                            />
                          </td>
                          <td className="sf-table-sku" style={{ fontSize: 11.5 }}>
                            {item.sku || item.item_sku_snapshot || '-'}
                          </td>
                          <td>
                            <div style={{ fontWeight: 600, color: '#1e293b' }}>{item.item_name_snapshot}</div>
                            {item.item_notes && (
                              <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>{item.item_notes}</div>
                            )}
                          </td>
                          <td style={{ textAlign: 'right' }} className="sf-table-num">
                            {formatCurrency(item.unit_price_at_order)}
                          </td>

                          {/* Admin: current available stock in warehouse */}
                          {isAdmin && isSubmitted && (
                            <td
                              style={{
                                textAlign: 'center',
                                fontWeight: 600,
                                color:
                                  (item.available_stock ?? 0) <= 0
                                    ? '#dc2626'
                                    : (item.available_stock ?? 0) < item.ordered_quantity
                                    ? '#d97706'
                                    : '#15803d',
                              }}
                              className="sf-table-num"
                            >
                              {formatQuantity(item.available_stock ?? 0)} {item.unit}
                            </td>
                          )}

                          <td style={{ textAlign: 'center', fontWeight: 600 }} className="sf-table-num">
                            {formatQuantity(item.ordered_quantity)}
                          </td>

                          {/* Approved/Shipped Qty Column: Editable input if Admin + SUBMITTED, text badge if CONFIRMED/SHIPPED */}
                          {isAdmin && isSubmitted ? (
                            <td style={{ textAlign: 'center' }}>
                              <input
                                type="number"
                                className="sf-form-input"
                                min="0"
                                max={item.ordered_quantity}
                                step={step}
                                value={approvedQuantities[item.id!] ?? item.ordered_quantity}
                                onChange={(e) => handleQtyChange(item.id!, e.target.value)}
                                disabled={isProcessingDecision}
                                style={{
                                  width: 76,
                                  textAlign: 'center',
                                  padding: '3px 6px',
                                  fontSize: 12.5,
                                  borderColor: exceedsStock
                                    ? '#dc2626'
                                    : (approvedQuantities[item.id!] ?? item.ordered_quantity) < item.ordered_quantity
                                    ? '#d97706'
                                    : undefined,
                                }}
                                title={`Maksimal ${item.ordered_quantity} ${item.unit}`}
                              />
                              {(approvedQuantities[item.id!] ?? item.ordered_quantity) < item.ordered_quantity && (
                                <div style={{ fontSize: 10.5, color: '#b45309', fontWeight: 600, marginTop: 2 }}>
                                  Dikurangi dari {formatQuantity(item.ordered_quantity)}
                                </div>
                              )}
                            </td>
                          ) : isConfirmed || isShipped ? (
                            <td style={{ textAlign: 'center', fontWeight: 700, color: '#15803d' }} className="sf-table-num">
                              {formatQuantity(item.confirmed_quantity ?? item.ordered_quantity)}
                            </td>
                          ) : null}

                          <td style={{ textAlign: 'center', color: '#64748b' }}>{item.unit}</td>
                          <td style={{ textAlign: 'right' }} className="sf-table-amount">
                            {formatCurrency(itemSubtotal)}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={10} style={{ textAlign: 'center', padding: 20, color: '#94a3b8' }}>
                        Tidak ada item dalam Purchase Order ini.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Cost Summary Box */}
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <div style={{ width: '100%', maxWidth: 380 }} className="sf-calc-box">
            {isAdmin && isSubmitted && (
              <div className="sf-calc-row">
                <span className="sf-calc-label">Total Diminta Restoran</span>
                <span className="sf-calc-val">{formatCurrency(order.total_amount)}</span>
              </div>
            )}
            <div className="sf-calc-row">
              <span className="sf-calc-label">
                {isConfirmed || isShipped || (isAdmin && isSubmitted) ? 'Subtotal Disetujui' : 'Subtotal Produk'}
              </span>
              <span className="sf-calc-val">
                {formatCurrency(isConfirmed || isShipped || (isAdmin && isSubmitted) ? confirmedSubtotal : order.subtotal_amount)}
              </span>
            </div>
            {order.tax_amount > 0 && (
              <div className="sf-calc-row">
                <span className="sf-calc-label">Pajak (PPN)</span>
                <span className="sf-calc-val">{formatCurrency(order.tax_amount)}</span>
              </div>
            )}
            {order.shipping_cost > 0 && (
              <div className="sf-calc-row">
                <span className="sf-calc-label">Biaya Pengiriman</span>
                <span className="sf-calc-val">{formatCurrency(order.shipping_cost)}</span>
              </div>
            )}
            <div
              className="sf-calc-row"
              style={{
                borderTop: '1px solid #cbd5e1',
                paddingTop: 8,
                marginTop: 4,
                fontSize: 14,
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontWeight: 700, color: '#0f172a' }}>
                  {isConfirmed || isShipped || (isAdmin && isSubmitted) ? 'Total Tagihan Konfirmasi' : 'Total Tagihan'}
                </span>
                {isPartialApproval && (
                  <span style={{ fontSize: 11, color: '#b45309', fontWeight: 600 }}>
                    * Persetujuan Sebagian
                  </span>
                )}
              </div>
              <span style={{ fontWeight: 700, color: '#1a4f8a', fontSize: 16 }}>
                {formatCurrency(isConfirmed || isShipped || (isAdmin && isSubmitted) ? confirmedSubtotal : order.total_amount)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}

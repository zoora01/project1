import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Download,
  Eye,
  KeyRound,
  RefreshCw,
  Search,
  ThumbsDown,
  ThumbsUp,
  UserCheck,
} from 'lucide-react';
import apiClient from '../lib/apiClient';
import { formatDate, formatDateTime } from '../lib/formatters';
import Modal from '../components/common/Modal';
import Pagination from '../components/common/Pagination';
import type { PaginationMeta } from '../types/product';

interface RegistrationItem {
  id: number;
  name: string;
  email: string;
  phone_number?: string;
  account_status: 'PENDING' | 'ACTIVE' | 'REJECTED' | 'SUSPENDED' | string;
  is_active: boolean;
  rejection_reason?: string | null;
  approved_by_name?: string | null;
  approved_at?: string | null;
  created_at: string;
  restaurant?: {
    id: number;
    name: string;
    business_type?: string;
    code?: string;
    address?: string;
    city?: string;
    phone_number?: string;
    contact_person?: string;
    pic_position?: string;
    has_document?: boolean;
    document_original_name?: string | null;
  } | null;
}

const STATUS_BADGE: Record<string, { label: string; bg: string; color: string }> = {
  PENDING: { label: 'Menunggu Verifikasi', bg: '#fef3c7', color: '#92400e' },
  ACTIVE: { label: 'Aktif', bg: '#dcfce7', color: '#166534' },
  REJECTED: { label: 'Ditolak', bg: '#fee2e2', color: '#991b1b' },
  SUSPENDED: { label: 'Dinonaktifkan', bg: '#e2e8f0', color: '#334155' },
};

export default function RegistrationsPage() {
  const [items, setItems] = useState<RegistrationItem[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ current_page: 1, last_page: 1, per_page: 15, total: 0 });
  const [currentPage, setCurrentPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  const [selected, setSelected] = useState<RegistrationItem | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [tempPasswordInfo, setTempPasswordInfo] = useState<{ email: string; password: string } | null>(null);

  const fetchRegistrations = async (page = 1) => {
    try {
      setIsLoading(true);
      setErrorMessage(null);
      const params: Record<string, any> = { page, per_page: 15 };
      if (statusFilter) params.status = statusFilter;
      if (searchQuery.trim()) params.q = searchQuery.trim();

      const res = await apiClient.get('/admin/registrations', { params });
      setItems(res.data.data || []);
      if (res.data.meta) {
        setMeta(res.data.meta);
        window.dispatchEvent(
          new CustomEvent('sf-registrations-updated', {
            detail: { pendingCount: res.data.meta.pending_count },
          })
        );
      }
    } catch (err: any) {
      setErrorMessage(err.response?.data?.message || 'Gagal memuat daftar pendaftaran.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchRegistrations(currentPage);
  }, [currentPage, statusFilter]);

  const handleApprove = async (id: number) => {
    try {
      setIsProcessing(true);
      const res = await apiClient.post(`/admin/registrations/${id}/approve`);
      setSuccessBanner(res.data.message);
      setSelected(res.data.data);
      fetchRegistrations(currentPage);
    } catch (err: any) {
      setErrorMessage(err.response?.data?.message || 'Gagal menyetujui pendaftaran.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReject = async (id: number) => {
    if (!rejectReason.trim()) {
      setErrorMessage('Alasan penolakan wajib diisi.');
      return;
    }
    try {
      setIsProcessing(true);
      const res = await apiClient.post(`/admin/registrations/${id}/reject`, {
        reason: rejectReason.trim(),
      });
      setSuccessBanner(res.data.message);
      setSelected(res.data.data);
      setShowRejectBox(false);
      setRejectReason('');
      fetchRegistrations(currentPage);
    } catch (err: any) {
      setErrorMessage(err.response?.data?.message || 'Gagal menolak pendaftaran.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSuspend = async (id: number) => {
    try {
      setIsProcessing(true);
      const res = await apiClient.post(`/admin/registrations/${id}/suspend`);
      setSuccessBanner(res.data.message);
      setSelected(res.data.data);
      fetchRegistrations(currentPage);
    } catch (err: any) {
      setErrorMessage(err.response?.data?.message || 'Gagal menonaktifkan akun.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleResetPassword = async (id: number) => {
    try {
      setIsProcessing(true);
      const res = await apiClient.post(`/admin/registrations/${id}/reset-password`);
      setTempPasswordInfo({
        email: res.data.data.email,
        password: res.data.data.temporary_password,
      });
    } catch (err: any) {
      setErrorMessage(err.response?.data?.message || 'Gagal mereset password.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownloadDocument = async (item: RegistrationItem) => {
    try {
      const res = await apiClient.get(`/admin/registrations/${item.id}/document`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', item.restaurant?.document_original_name || `dokumen-${item.id}`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      setErrorMessage('Gagal mengunduh dokumen pendaftaran.');
    }
  };

  return (
    <div className="sf-page">
      <div className="sf-page-header">
        <div>
          <h1 className="sf-title">Pendaftaran Masuk & Akun Restoran</h1>
          <p className="sf-subtitle">
            Verifikasi pendaftar restoran baru, tinjau dokumen usaha, dan kelola status akses mitra.
          </p>
        </div>
        <div className="sf-page-header-actions">
          <button
            type="button"
            className="sf-btn sf-btn--secondary"
            onClick={() => fetchRegistrations(currentPage)}
            disabled={isLoading}
          >
            <RefreshCw size={14} className={isLoading ? 'sf-btn-spinner' : ''} />
            Segarkan
          </button>
        </div>
      </div>

      {successBanner && (
        <div
          className="sf-alert-card"
          style={{ borderColor: '#bbf7d0', backgroundColor: '#f0fdf4', marginBottom: 14, justifyContent: 'space-between' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CheckCircle2 size={16} color="#15803d" />
            <span style={{ fontSize: 13, color: '#166534' }}>{successBanner}</span>
          </div>
          <button
            type="button"
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#15803d', fontSize: 12 }}
            onClick={() => setSuccessBanner(null)}
          >
            Tutup
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="sf-alert-card" style={{ borderColor: '#fecaca', backgroundColor: '#fef2f2', marginBottom: 14 }}>
          <AlertCircle size={16} color="#b91c1c" />
          <span style={{ fontSize: 13, color: '#b91c1c' }}>{errorMessage}</span>
        </div>
      )}

      {/* Filter Bar */}
      <div className="sf-table-card" style={{ padding: '14px 16px', marginBottom: 16 }}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setCurrentPage(1);
            fetchRegistrations(1);
          }}
          style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}
        >
          <div style={{ flex: '1 1 240px', position: 'relative' }}>
            <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              className="sf-form-input"
              style={{ paddingLeft: 32 }}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama restoran, PIC, kota, atau email..."
            />
          </div>
          <select
            className="sf-select"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="">Semua Status</option>
            <option value="PENDING">Menunggu Verifikasi</option>
            <option value="ACTIVE">Aktif</option>
            <option value="REJECTED">Ditolak</option>
            <option value="SUSPENDED">Dinonaktifkan</option>
          </select>
          <button type="submit" className="sf-btn sf-btn--primary sf-btn--sm">
            Cari
          </button>
        </form>
      </div>

      {/* Table */}
      <div className="sf-table-card">
        <div className="sf-table-wrapper">
          <table className="sf-table">
            <thead>
              <tr>
                <th>Restoran</th>
                <th>Penanggung Jawab</th>
                <th>Kota</th>
                <th>Tanggal Daftar</th>
                <th style={{ textAlign: 'center' }}>Status</th>
                <th style={{ textAlign: 'center' }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 36, color: '#64748b' }}>
                    Memuat data pendaftaran...
                  </td>
                </tr>
              ) : items.length > 0 ? (
                items.map((item) => {
                  const badge = STATUS_BADGE[item.account_status] || STATUS_BADGE.PENDING;
                  const isPending = item.account_status === 'PENDING';
                  return (
                    <tr key={item.id} style={{ backgroundColor: isPending ? '#fffbeb' : undefined }}>
                      <td>
                        <div style={{ fontWeight: 700, color: '#0f172a' }}>{item.restaurant?.name || '—'}</div>
                        <div style={{ fontSize: 12, color: '#64748b', textTransform: 'capitalize' }}>
                          {item.restaurant?.business_type || 'Restoran'}
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, color: '#1e293b' }}>{item.name}</div>
                        <div style={{ fontSize: 12, color: '#64748b' }}>{item.email}</div>
                      </td>
                      <td>{item.restaurant?.city || '—'}</td>
                      <td>{formatDate(item.created_at)}</td>
                      <td style={{ textAlign: 'center' }}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '3px 10px',
                            borderRadius: 999,
                            fontSize: 11.5,
                            fontWeight: 600,
                            backgroundColor: badge.bg,
                            color: badge.color,
                          }}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <button
                          type="button"
                          className={`sf-btn sf-btn--sm ${isPending ? 'sf-btn--primary' : 'sf-btn--secondary'}`}
                          onClick={() => {
                            setSelected(item);
                            setShowRejectBox(false);
                            setRejectReason('');
                          }}
                        >
                          <Eye size={13} />
                          {isPending ? 'Tinjau' : 'Detail'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 36, color: '#64748b' }}>
                    Tidak ada data pendaftaran restoran.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {meta.last_page > 1 && (
          <div style={{ padding: '12px 16px', borderTop: '1px solid #e2e8f0' }}>
            <Pagination meta={meta} onPageChange={(p) => setCurrentPage(p)} isLoading={isLoading} />
          </div>
        )}
      </div>

      {/* Detail Modal */}
      <Modal
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={`Detail Pendaftaran: ${selected?.restaurant?.name || selected?.name || ''}`}
        size="lg"
        footer={
          selected && (
            <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', flexWrap: 'wrap', gap: 8 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {selected.account_status === 'ACTIVE' && (
                  <>
                    <button
                      type="button"
                      className="sf-btn sf-btn--secondary sf-btn--sm"
                      onClick={() => handleResetPassword(selected.id)}
                      disabled={isProcessing}
                    >
                      <KeyRound size={14} />
                      Reset Password
                    </button>
                    <button
                      type="button"
                      className="sf-btn sf-btn--danger sf-btn--sm"
                      onClick={() => handleSuspend(selected.id)}
                      disabled={isProcessing}
                    >
                      <Ban size={14} />
                      Nonaktifkan Akun
                    </button>
                  </>
                )}
                {selected.account_status === 'SUSPENDED' && (
                  <button
                    type="button"
                    className="sf-btn sf-btn--primary sf-btn--sm"
                    onClick={() => handleApprove(selected.id)}
                    disabled={isProcessing}
                  >
                    <UserCheck size={14} />
                    Aktifkan Kembali
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                {(selected.account_status === 'PENDING' || selected.account_status === 'REJECTED') && (
                  <>
                    {!showRejectBox && (
                      <button
                        type="button"
                        className="sf-btn sf-btn--danger sf-btn--sm"
                        onClick={() => setShowRejectBox(true)}
                        disabled={isProcessing}
                      >
                        <ThumbsDown size={14} />
                        Tolak
                      </button>
                    )}
                    <button
                      type="button"
                      className="sf-btn sf-btn--primary sf-btn--sm"
                      style={{ backgroundColor: '#15803d', borderColor: '#166534' }}
                      onClick={() => handleApprove(selected.id)}
                      disabled={isProcessing}
                    >
                      <ThumbsUp size={14} />
                      Setujui
                    </button>
                  </>
                )}
                <button type="button" className="sf-btn sf-btn--secondary sf-btn--sm" onClick={() => setSelected(null)}>
                  Tutup
                </button>
              </div>
            </div>
          )
        }
      >
        {selected && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, fontSize: 13.5 }}>
            <div className="sf-detail-table">
              <div className="sf-detail-row">
                <span className="sf-detail-label">Nama Restoran / Usaha</span>
                <span className="sf-detail-value" style={{ fontWeight: 700 }}>{selected.restaurant?.name || '—'}</span>
              </div>
              <div className="sf-detail-row">
                <span className="sf-detail-label">Jenis Usaha</span>
                <span className="sf-detail-value" style={{ textTransform: 'capitalize' }}>
                  {selected.restaurant?.business_type || '—'}
                </span>
              </div>
              <div className="sf-detail-row">
                <span className="sf-detail-label">Alamat Pengiriman</span>
                <span className="sf-detail-value">{selected.restaurant?.address || '—'}</span>
              </div>
              <div className="sf-detail-row">
                <span className="sf-detail-label">Kota</span>
                <span className="sf-detail-value">{selected.restaurant?.city || '—'}</span>
              </div>
              <div className="sf-detail-row">
                <span className="sf-detail-label">Penanggung Jawab</span>
                <span className="sf-detail-value">
                  {selected.name} ({selected.restaurant?.pic_position || 'PIC'})
                </span>
              </div>
              <div className="sf-detail-row">
                <span className="sf-detail-label">Telepon / WhatsApp</span>
                <span className="sf-detail-value">{selected.phone_number || '—'}</span>
              </div>
              <div className="sf-detail-row">
                <span className="sf-detail-label">Email Akun</span>
                <span className="sf-detail-value">{selected.email}</span>
              </div>
              <div className="sf-detail-row">
                <span className="sf-detail-label">Dokumen Usaha</span>
                <span className="sf-detail-value">
                  {selected.restaurant?.has_document ? (
                    <button
                      type="button"
                      className="sf-btn sf-btn--secondary sf-btn--sm"
                      onClick={() => handleDownloadDocument(selected)}
                    >
                      <Download size={13} />
                      {selected.restaurant.document_original_name || 'Unduh Dokumen'}
                    </button>
                  ) : (
                    <span style={{ color: '#94a3b8' }}>Tidak ada dokumen diunggah</span>
                  )}
                </span>
              </div>
              {selected.approved_by_name && (
                <div className="sf-detail-row">
                  <span className="sf-detail-label">Disetujui Oleh</span>
                  <span className="sf-detail-value">
                    {selected.approved_by_name} • {selected.approved_at ? formatDateTime(selected.approved_at) : ''}
                  </span>
                </div>
              )}
              {selected.rejection_reason && (
                <div className="sf-detail-row">
                  <span className="sf-detail-label">Alasan Penolakan</span>
                  <span className="sf-detail-value" style={{ color: '#b91c1c' }}>{selected.rejection_reason}</span>
                </div>
              )}
            </div>

            {showRejectBox && (
              <div style={{ padding: 12, backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: 6 }}>
                <label className="sf-form-label sf-form-label-required" style={{ color: '#991b1b' }}>
                  Alasan Penolakan
                </label>
                <textarea
                  className="sf-form-textarea"
                  rows={2}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Jelaskan alasan penolakan agar pendaftar dapat memperbaiki..."
                />
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 8 }}>
                  <button type="button" className="sf-btn sf-btn--secondary sf-btn--sm" onClick={() => setShowRejectBox(false)}>
                    Batal
                  </button>
                  <button
                    type="button"
                    className="sf-btn sf-btn--danger sf-btn--sm"
                    onClick={() => handleReject(selected.id)}
                    disabled={isProcessing}
                  >
                    Konfirmasi Tolak
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* One-time Temporary Password Modal */}
      <Modal
        isOpen={Boolean(tempPasswordInfo)}
        onClose={() => setTempPasswordInfo(null)}
        title="Password Sementara Dibuat"
        size="default"
        footer={
          <button type="button" className="sf-btn sf-btn--primary" onClick={() => setTempPasswordInfo(null)}>
            Tutup
          </button>
        }
      >
        {tempPasswordInfo && (
          <div style={{ fontSize: 13.5, color: '#334155' }}>
            <p style={{ marginTop: 0 }}>
              Password sementara untuk <strong>{tempPasswordInfo.email}</strong> (hanya tampil satu kali):
            </p>
            <div
              style={{
                padding: '12px 14px',
                backgroundColor: '#f1f5f9',
                borderRadius: 6,
                fontFamily: 'monospace',
                fontSize: 18,
                fontWeight: 700,
                textAlign: 'center',
                letterSpacing: 1,
                color: '#0f172a',
              }}
            >
              {tempPasswordInfo.password}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}


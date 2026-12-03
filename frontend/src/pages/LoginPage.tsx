/**
 * LoginPage — SupplyFlow Premium B2B Split Screen Login.
 *
 * Visual hierarchy & composition reference: PanenSegar Portal Mitra B2B.
 * - Left Panel (42%): Brand storytelling, high-res fresh supply visual,
 *   glassmorphic customer testimonials reel, trusted partners badge, legal notice.
 * - Right Panel (58%): Centered B2B login form, input icons, password reveal,
 *   remember me checkbox, role-aware auth handling, quick demo selector.
 */
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import apiClient from '../lib/apiClient';
import Modal from '../components/common/Modal';
import Button from '../components/common/Button';
import ThemeToggle from '../components/common/ThemeToggle';
import type { LoginCredentials } from '../types/auth';

interface LocationState {
  from?: { pathname: string };
}

export default function LoginPage() {
  const { login, isAuthenticated, isLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [rejectedInfo, setRejectedInfo] = useState<{
    reason?: string;
    resubmitToken: string;
    resubmitData: any;
  } | null>(null);
  const [modalContent, setModalContent] = useState<{ title: string; message: string } | null>(null);
  const [companyName, setCompanyName] = useState('PT Wiragati Utama');

  const emailRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    apiClient
      .get('/company-info')
      .then((res) => {
        if (res.data?.data?.name) setCompanyName(res.data.data.name);
      })
      .catch(() => {});
  }, []);

  // Focus email on mount
  useEffect(() => {
    emailRef.current?.focus();
  }, []);

  // If already authenticated, redirect away to target or /dashboard
  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      const state = location.state as LocationState;
      navigate(state?.from?.pathname ?? '/dashboard', { replace: true });
    }
  }, [isAuthenticated, isLoading, location.state, navigate]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage('');
    setRejectedInfo(null);

    if (!email.trim() || !password) {
      setErrorMessage('Email dan kata sandi wajib diisi.');
      return;
    }

    setIsSubmitting(true);
    const credentials: LoginCredentials = { email: email.trim(), password };

    try {
      await login(credentials);
      const state = location.state as LocationState;
      navigate(state?.from?.pathname ?? '/dashboard', { replace: true });
    } catch (err: unknown) {
      let message = 'Login gagal. Periksa kembali email dan kata sandi Anda.';

      if (err && typeof err === 'object' && 'response' in err) {
        const response = (err as { response?: { data?: any; status?: number } }).response;
        if (response?.status === 403 && response.data?.account_status === 'REJECTED') {
          setRejectedInfo({
            reason: response.data.rejection_reason,
            resubmitToken: response.data.resubmit_token,
            resubmitData: response.data.registration_data,
          });
          message = '';
        } else if (response?.status === 422 || response?.status === 401) {
          message = response.data?.message ?? message;
        } else if (response?.status === 429) {
          message = 'Terlalu banyak percobaan. Harap tunggu beberapa saat.';
        } else if (response?.status === 500) {
          message = 'Terjadi kesalahan sistem server. Hubungi tim teknis SupplyFlow.';
        }
      }

      if (message) {
        setErrorMessage(message);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Show minimal loading spinner until initial auth restore is verified
  if (isLoading) {
    return (
      <div className="sf-loading-screen" aria-label="Memuat sesi...">
        <div className="sf-loading-spinner" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className="sf-auth-shell">
      <div className="sf-auth-theme-float">
        <ThemeToggle />
      </div>
      {/* ── PANEL KIRI: Brand & Visual Storytelling (42% Lebar Layar) ─────────── */}
      <aside className="sf-auth-brand" aria-label="Tentang SupplyFlow B2B Persediaan">
        {/* Brand Header */}
        <div className="sf-auth-brand-top">
          <div className="sf-auth-logo">
            <span className="sf-auth-logo-mark" aria-hidden="true">SF</span>
            <span className="sf-auth-logo-word">SupplyFlow</span>
            <span className="sf-auth-logo-badge">B2B Persediaan</span>
          </div>

          {/* Hero Promotional Statement */}
          <h2 className="sf-auth-hero-title">
            Solusi Persediaan Bahan Baku Segar untuk Bisnis Anda.
          </h2>
          <p className="sf-auth-hero-copy">
            Kelola persediaan, pantau harga komoditas harian, dan kendalikan seluruh rantai pasok bahan baku segar {companyName} dalam satu platform terpadu.
          </p>
        </div>

        {/* Footer Legal */}
        <div className="sf-auth-trust">
          <p className="sf-auth-legal">
            &copy; 2026 SupplyFlow — {companyName}. Sistem Informasi Pemesanan &amp; Manajemen Persediaan Pangan.
          </p>
        </div>
      </aside>

      {/* ── PANEL KANAN: Area Login (58% Lebar Layar) ────────────────────────── */}
      <main className="sf-auth-main">
        <div className="sf-auth-form-container">
          <section className="sf-auth-panel" aria-labelledby="signin-heading">
            <h1 className="sf-auth-title" id="signin-heading">
              Selamat Datang Kembali!
            </h1>
            <p className="sf-auth-subtitle">
              Masuk ke portal SupplyFlow untuk melanjutkan aktivitas bisnis Anda.
            </p>

            {/* Error Notification */}
            {errorMessage && (
              <div className="sf-alert-card sf-alert-card--error" role="alert" style={{ marginBottom: 20 }}>
                <div className="sf-alert-card__content">
                  <div className="sf-alert-card__message">{errorMessage}</div>
                </div>
              </div>
            )}

            {/* Login Form */}
            <form onSubmit={handleSubmit} noValidate aria-label="Form autentikasi SupplyFlow">
              {/* Field 1: Email / Identity */}
              <div className="sf-auth-field">
                <label className="sf-auth-label" htmlFor="sf-auth-email">
                  Email atau ID Mitra Bisnis
                </label>
                <div className="sf-auth-control">
                  <Mail size={16} className="sf-auth-icon" aria-hidden="true" />
                  <input
                    ref={emailRef}
                    id="sf-auth-email"
                    type="email"
                    className="sf-auth-input"
                    autoComplete="username email"
                    placeholder="nama@perusahaan.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setErrorMessage('');
                    }}
                    disabled={isSubmitting}
                    required
                    aria-required="true"
                  />
                </div>
              </div>

              {/* Field 2: Password with Reveal Toggle */}
              <div className="sf-auth-field">
                <label className="sf-auth-label" htmlFor="sf-auth-password">
                  Kata Sandi
                </label>
                <div className="sf-auth-control">
                  <Lock size={16} className="sf-auth-icon" aria-hidden="true" />
                  <input
                    id="sf-auth-password"
                    type={showPassword ? 'text' : 'password'}
                    className="sf-auth-input"
                    autoComplete="current-password"
                    placeholder="Masukkan kata sandi akun Anda"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setErrorMessage('');
                    }}
                    disabled={isSubmitting}
                    required
                    aria-required="true"
                  />
                  <button
                    type="button"
                    className="sf-auth-toggle-pwd"
                    onClick={() => setShowPassword(!showPassword)}
                    title={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              {/* Row: Remember Me & Forgot Password */}
              <div className="sf-auth-row">
                <label className="sf-auth-checkbox">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                  />
                  <span>Ingat akun saya</span>
                </label>

                <button
                  type="button"
                  className="sf-auth-link"
                  onClick={() => navigate('/forgot-password')}
                >
                  Lupa kata sandi?
                </button>
              </div>

              {rejectedInfo && (
                <div
                  style={{
                    padding: '12px 14px',
                    borderRadius: 8,
                    backgroundColor: '#fef2f2',
                    border: '1px solid #fecaca',
                    marginBottom: 14,
                    fontSize: 13,
                    color: '#991b1b',
                  }}
                >
                  <div style={{ fontWeight: 700, marginBottom: 4 }}>Pendaftaran Anda Ditolak</div>
                  <div style={{ marginBottom: 10 }}>
                    Alasan: {rejectedInfo.reason || 'Data pendaftaran belum memenuhi syarat.'}
                  </div>
                  <button
                    type="button"
                    className="sf-btn sf-btn--primary sf-btn--sm"
                    onClick={() =>
                      navigate('/register', {
                        state: {
                          resubmitToken: rejectedInfo.resubmitToken,
                          resubmitData: rejectedInfo.resubmitData,
                        },
                      })
                    }
                  >
                    Perbaiki dan Ajukan Ulang
                  </button>
                </div>
              )}

              {/* Submit CTA Button */}
              <button
                type="submit"
                className="sf-auth-submit"
                disabled={isSubmitting}
                aria-busy={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <span className="sf-btn-spinner" aria-hidden="true" />
                    <span>Memverifikasi Sesi...</span>
                  </>
                ) : (
                  <span>Masuk ke SupplyFlow</span>
                )}
              </button>
            </form>

            {/* Registration Guidance */}
            <p className="sf-auth-switch">
              Belum punya akun mitra restoran?{' '}
              <button
                type="button"
                onClick={() => navigate('/register')}
              >
                Daftar
              </button>
            </p>
          </section>
        </div>

        {/* Footer Navigation */}
        <footer className="sf-auth-footer" aria-label="Informasi Hukum dan Bantuan">
          <button
            type="button"
            onClick={() =>
              setModalContent({
                title: 'Syarat & Ketentuan Penggunaan',
                message:
                  'Akses portal SupplyFlow tunduk pada Perjanjian Kerjasama Persediaan Komoditas Pangan B2B. Semua transaksi pesanan, penerimaan barang, dan pembayaran dicatat dalam log audit resmi.',
              })
            }
          >
            Syarat &amp; Ketentuan
          </button>
          <span>&bull;</span>
          <button
            type="button"
            onClick={() =>
              setModalContent({
                title: 'Kebijakan Privasi Data',
                message:
                  'Data identitas perusahaan, harga pasokan bahan, transaksi PO, dan invoice dilindungi dengan enkripsi standar enterprise dan hanya dapat diakses oleh pihak yang berwenang.',
              })
            }
          >
            Kebijakan Privasi
          </button>
          <span>&bull;</span>
          <button
            type="button"
            onClick={() =>
              setModalContent({
                title: 'Pusat Bantuan & Layanan Pelanggan',
                message:
                  'Butuh bantuan operasional persediaan? Tim Helpdesk SupplyFlow beroperasi setiap hari Senin - Sabtu pukul 06.00 - 18.00 WIB untuk memastikan kelancaran rantai pasok dapur Anda.',
              })
            }
          >
            Pusat Bantuan
          </button>
        </footer>
      </main>

      {/* ── Dialog / Modal Info Bantuan & Hukum ──────────────────────────────── */}
      <Modal
        isOpen={Boolean(modalContent)}
        onClose={() => setModalContent(null)}
        title={modalContent?.title || ''}
        footer={
          <Button variant="primary" size="sm" onClick={() => setModalContent(null)}>
            Mengerti
          </Button>
        }
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, lineHeight: 1.6, fontSize: 13.5, color: '#334155' }}>
          <ShieldCheck size={20} color="#059669" style={{ flexShrink: 0, marginTop: 2 }} />
          <p style={{ margin: 0 }}>{modalContent?.message}</p>
        </div>
      </Modal>
    </div>
  );
}

import { type FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Mail } from 'lucide-react';
import apiClient from '../lib/apiClient';
import ThemeToggle from '../components/common/ThemeToggle';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    if (!email.trim()) {
      setErrorMessage('Email wajib diisi.');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await apiClient.post('/auth/forgot-password', { email: email.trim() });
      setSuccessMessage(
        res.data.message ||
          'Jika email terdaftar dan aktif, tautan reset kata sandi telah dikirim ke email Anda.'
      );
    } catch (err: any) {
      setErrorMessage(err.response?.data?.message || 'Gagal memproses permintaan reset kata sandi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="sf-auth-centered">
      <div className="sf-auth-theme-float">
        <ThemeToggle />
      </div>
      <div className="sf-ambient-bg" aria-hidden="true">
        <div className="sf-ambient-blob sf-ambient-blob--1" />
        <div className="sf-ambient-blob sf-ambient-blob--2" />
      </div>
      <div className="sf-card" style={{ maxWidth: 440, width: '100%', padding: '28px 26px', borderRadius: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
          <span className="sf-auth-logo-mark" aria-hidden="true">SF</span>
          <div>
            <h1 style={{ margin: 0, fontSize: 19, fontWeight: 700, color: '#0f172a' }}>
              Lupa Kata Sandi
            </h1>
            <div style={{ fontSize: 12.5, color: '#64748b' }}>
              Tautan reset berlaku 60 menit dan hanya untuk satu kali pakai.
            </div>
          </div>
        </div>

        {errorMessage && (
          <div className="sf-alert-card" style={{ borderColor: '#fecaca', backgroundColor: '#fef2f2', marginBottom: 14 }}>
            <AlertCircle size={16} color="#b91c1c" />
            <div style={{ fontSize: 13, color: '#b91c1c' }}>{errorMessage}</div>
          </div>
        )}

        {successMessage ? (
          <div style={{ textAlign: 'center', padding: '12px 0' }}>
            <div
              className="sf-alert-card"
              style={{ borderColor: '#bbf7d0', backgroundColor: '#f0fdf4', marginBottom: 18, textAlign: 'left' }}
            >
              <CheckCircle2 size={18} color="#15803d" style={{ flexShrink: 0 }} />
              <div style={{ fontSize: 13.5, color: '#166534' }}>{successMessage}</div>
            </div>
            <Link to="/login" className="sf-btn sf-btn--primary" style={{ display: 'inline-flex', textDecoration: 'none' }}>
              Kembali ke Halaman Masuk
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="sf-form-group">
              <label className="sf-form-label sf-form-label-required">Email Terdaftar</label>
              <div style={{ position: 'relative' }}>
                <input
                  type="email"
                  className="sf-form-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@perusahaan.com"
                  required
                  disabled={isSubmitting}
                />
              </div>
            </div>

            <button type="submit" className="sf-btn sf-btn--primary" disabled={isSubmitting}>
              <Mail size={15} />
              <span>{isSubmitting ? 'Mengirim...' : 'Kirim Tautan Reset'}</span>
            </button>

            <div style={{ textAlign: 'center', marginTop: 4 }}>
              <Link
                to="/login"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  fontSize: 13,
                  color: '#475569',
                  textDecoration: 'none',
                }}
              >
                <ArrowLeft size={14} />
                Kembali ke Login
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}


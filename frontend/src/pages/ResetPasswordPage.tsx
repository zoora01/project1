import { type FormEvent, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Lock } from 'lucide-react';
import apiClient from '../lib/apiClient';
import ThemeToggle from '../components/common/ThemeToggle';

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const initialToken = searchParams.get('token') || '';
  const initialEmail = searchParams.get('email') || '';

  const [email, setEmail] = useState(initialEmail);
  const [token] = useState(initialToken);
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!token || !email.trim()) {
      setErrorMessage('Tautan reset kata sandi tidak lengkap atau tidak valid.');
      return;
    }
    if (password.length < 8) {
      setErrorMessage('Kata sandi baru minimal 8 karakter.');
      return;
    }
    if (password !== passwordConfirmation) {
      setErrorMessage('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    try {
      setIsSubmitting(true);
      await apiClient.post('/auth/reset-password', {
        email: email.trim(),
        token,
        password,
        password_confirmation: passwordConfirmation,
      });
      setIsSuccess(true);
    } catch (err: any) {
      const resData = err.response?.data;
      if (resData?.errors) {
        const firstErr = Object.values(resData.errors)[0] as string[];
        setErrorMessage(firstErr?.[0] || resData.message || 'Gagal mereset kata sandi.');
      } else {
        setErrorMessage(resData?.message || 'Tautan tidak valid atau sudah kedaluwarsa.');
      }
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
              Atur Kata Sandi Baru
            </h1>
            <div style={{ fontSize: 12.5, color: '#64748b' }}>
              Masukkan kata sandi baru minimal 8 karakter.
            </div>
          </div>
        </div>

        {errorMessage && (
          <div className="sf-alert-card" style={{ borderColor: '#fecaca', backgroundColor: '#fef2f2', marginBottom: 14 }}>
            <AlertCircle size={16} color="#b91c1c" />
            <div style={{ fontSize: 13, color: '#b91c1c' }}>{errorMessage}</div>
          </div>
        )}

        {isSuccess ? (
          <div style={{ textAlign: 'center', padding: '12px 0' }}>
            <div
              className="sf-alert-card"
              style={{ borderColor: '#bbf7d0', backgroundColor: '#f0fdf4', marginBottom: 18, textAlign: 'left' }}
            >
              <CheckCircle2 size={18} color="#15803d" style={{ flexShrink: 0 }} />
              <div style={{ fontSize: 13.5, color: '#166534' }}>
                Kata sandi berhasil diperbarui. Silakan masuk menggunakan kata sandi baru Anda.
              </div>
            </div>
            <Link to="/login" className="sf-btn sf-btn--primary" style={{ display: 'inline-flex', textDecoration: 'none' }}>
              Masuk ke SupplyFlow
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="sf-form-group">
              <label className="sf-form-label">Email Akun</label>
              <input
                type="email"
                className="sf-form-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                readOnly={Boolean(initialEmail)}
                required
              />
            </div>

            <div className="sf-form-group">
              <label className="sf-form-label sf-form-label-required">Kata Sandi Baru</label>
              <input
                type="password"
                className="sf-form-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 8 karakter"
                minLength={8}
                required
              />
            </div>

            <div className="sf-form-group">
              <label className="sf-form-label sf-form-label-required">Konfirmasi Kata Sandi Baru</label>
              <input
                type="password"
                className="sf-form-input"
                value={passwordConfirmation}
                onChange={(e) => setPasswordConfirmation(e.target.value)}
                placeholder="Ulangi kata sandi baru"
                required
              />
            </div>

            <button type="submit" className="sf-btn sf-btn--primary" disabled={isSubmitting}>
              <Lock size={15} />
              <span>{isSubmitting ? 'Menyimpan...' : 'Simpan Kata Sandi Baru'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}


import { type FormEvent, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileUp,
  ShieldCheck,
} from 'lucide-react';
import apiClient from '../lib/apiClient';
import ThemeToggle from '../components/common/ThemeToggle';

interface ResubmitState {
  resubmitToken?: string;
  resubmitData?: {
    email?: string;
    pic_name?: string;
    phone_number?: string;
    restaurant_name?: string;
    business_type?: string;
    address?: string;
    city?: string;
    pic_position?: string;
  };
}

export default function RegisterPage() {
  const location = useLocation();
  const state = (location.state as ResubmitState) || {};
  const isResubmit = Boolean(state.resubmitToken && state.resubmitData);

  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Data Usaha
  const [restaurantName, setRestaurantName] = useState(state.resubmitData?.restaurant_name || '');
  const [businessType, setBusinessType] = useState(state.resubmitData?.business_type || 'restoran');
  const [address, setAddress] = useState(state.resubmitData?.address || '');
  const [city, setCity] = useState(state.resubmitData?.city || '');

  // Step 2: Penanggung Jawab & Dokumen Opsional
  const [picName, setPicName] = useState(state.resubmitData?.pic_name || '');
  const [picPosition, setPicPosition] = useState(state.resubmitData?.pic_position || '');
  const [phoneNumber, setPhoneNumber] = useState(state.resubmitData?.phone_number || '');
  const [documentFile, setDocumentFile] = useState<File | null>(null);

  // Step 3: Akun
  const [email, setEmail] = useState(state.resubmitData?.email || '');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [isSuccess, setIsSuccess] = useState(false);

  const validateStep1 = () => {
    setErrorMessage('');
    if (!restaurantName.trim() || !businessType || !address.trim() || !city.trim()) {
      setErrorMessage('Semua kolom data usaha wajib diisi.');
      return false;
    }
    return true;
  };

  const validateStep2 = () => {
    setErrorMessage('');
    if (!picName.trim() || !picPosition.trim() || !phoneNumber.trim()) {
      setErrorMessage('Nama lengkap, jabatan, dan nomor telepon/WhatsApp wajib diisi.');
      return false;
    }
    if (!/^[0-9+\-\s()]{8,20}$/.test(phoneNumber.trim())) {
      setErrorMessage('Format nomor telepon/WhatsApp tidak valid (8-20 digit).');
      return false;
    }
    if (documentFile) {
      const validTypes = ['image/jpeg', 'image/png', 'application/pdf'];
      if (!validTypes.includes(documentFile.type)) {
        setErrorMessage('Dokumen harus berformat JPG, PNG, atau PDF.');
        return false;
      }
      if (documentFile.size > 2 * 1024 * 1024) {
        setErrorMessage('Ukuran file dokumen maksimal 2 MB.');
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    if (step === 1 && validateStep1()) {
      setStep(2);
    } else if (step === 2 && validateStep2()) {
      setStep(3);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setFieldErrors({});

    if (!email.trim()) {
      setErrorMessage('Email wajib diisi.');
      return;
    }
    if (!isResubmit && (!password || password.length < 8)) {
      setErrorMessage('Kata sandi minimal 8 karakter.');
      return;
    }
    if (password && password.length < 8) {
      setErrorMessage('Kata sandi minimal 8 karakter.');
      return;
    }
    if (password !== passwordConfirmation) {
      setErrorMessage('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    const formData = new FormData();
    formData.append('restaurant_name', restaurantName.trim());
    formData.append('business_type', businessType);
    formData.append('address', address.trim());
    formData.append('city', city.trim());
    formData.append('pic_name', picName.trim());
    formData.append('pic_position', picPosition.trim());
    formData.append('phone_number', phoneNumber.trim());
    formData.append('email', email.trim());
    if (password) {
      formData.append('password', password);
      formData.append('password_confirmation', passwordConfirmation);
    }
    if (documentFile) {
      formData.append('document', documentFile);
    }
    if (isResubmit && state.resubmitToken) {
      formData.append('resubmit_token', state.resubmitToken);
    }

    try {
      setIsSubmitting(true);
      const endpoint = isResubmit ? '/auth/resubmit-registration' : '/auth/register';
      await apiClient.post(endpoint, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setIsSuccess(true);
    } catch (err: any) {
      const resData = err.response?.data;
      if (resData?.errors) {
        setFieldErrors(resData.errors);
        const firstErr = Object.values(resData.errors)[0] as string[];
        setErrorMessage(firstErr?.[0] || resData.message || 'Periksa kembali isian formulir.');
      } else {
        setErrorMessage(resData?.message || 'Gagal mengirim pendaftaran.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isSuccess) {
    return (
      <div className="sf-auth-centered">
        <div className="sf-ambient-bg" aria-hidden="true">
          <div className="sf-ambient-blob sf-ambient-blob--1" />
          <div className="sf-ambient-blob sf-ambient-blob--2" />
        </div>
        <div
          className="sf-card"
          style={{ maxWidth: 480, width: '100%', padding: '32px 28px', textAlign: 'center', borderRadius: 16 }}
        >
          <div
            style={{
              width: 60,
              height: 60,
              borderRadius: '50%',
              backgroundColor: '#dcfce7',
              color: '#15803d',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 16,
            }}
          >
            <CheckCircle2 size={30} />
          </div>
          <h1 style={{ margin: '0 0 10px', fontSize: 21, fontWeight: 700, color: '#0f172a' }}>
            Pendaftaran Terkirim
          </h1>
          <p style={{ margin: '0 0 22px', fontSize: 14, color: '#475569', lineHeight: 1.6 }}>
            Pendaftaran terkirim, akun Anda sedang diperiksa Admin. Anda akan menerima pemberitahuan melalui email setelah pendaftaran disetujui.
          </p>
          <Link to="/login" className="sf-btn sf-btn--primary" style={{ display: 'inline-flex', textDecoration: 'none' }}>
            Kembali ke Halaman Masuk
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="sf-auth-centered">
      <div className="sf-auth-theme-float">
        <ThemeToggle />
      </div>
      <div className="sf-ambient-bg" aria-hidden="true">
        <div className="sf-ambient-blob sf-ambient-blob--1" />
        <div className="sf-ambient-blob sf-ambient-blob--2" />
      </div>
      <div className="sf-card" style={{ maxWidth: 560, width: '100%', padding: '28px 26px', borderRadius: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="sf-auth-logo-mark" aria-hidden="true">SF</span>
            <div>
              <h1 style={{ margin: 0, fontSize: 19, fontWeight: 700, color: '#0f172a' }}>
                {isResubmit ? 'Perbaiki & Ajukan Ulang Pendaftaran' : 'Pendaftaran Mitra Restoran'}
              </h1>
              <div style={{ fontSize: 12.5, color: '#64748b' }}>
                Langkah {step} dari 3 • Verifikasi Admin B2B SupplyFlow
              </div>
            </div>
          </div>
          <Link to="/login" style={{ fontSize: 13, color: '#2563eb', textDecoration: 'none', fontWeight: 600 }}>
            Sudah punya akun? Masuk
          </Link>
        </div>

        {/* Step Indicator */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 20 }}>
          {[
            { num: 1, label: 'Data Usaha' },
            { num: 2, label: 'Penanggung Jawab' },
            { num: 3, label: 'Akun Login' },
          ].map((s) => (
            <div
              key={s.num}
              style={{
                padding: '7px 10px',
                borderRadius: 6,
                fontSize: 12,
                fontWeight: 600,
                textAlign: 'center',
                backgroundColor: step === s.num ? '#1e40af' : step > s.num ? '#dcfce7' : '#f1f5f9',
                color: step === s.num ? '#fff' : step > s.num ? '#166534' : '#64748b',
              }}
            >
              {s.num}. {s.label}
            </div>
          ))}
        </div>

        {errorMessage && (
          <div
            className="sf-alert-card"
            style={{ borderColor: '#fecaca', backgroundColor: '#fef2f2', marginBottom: 16 }}
            role="alert"
          >
            <AlertCircle size={16} color="#b91c1c" />
            <div style={{ fontSize: 13, color: '#b91c1c' }}>{errorMessage}</div>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {step === 1 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="sf-form-group">
                <label className="sf-form-label sf-form-label-required">Nama Restoran / Usaha</label>
                <div style={{ position: 'relative' }}>
                  <input
                    type="text"
                    className="sf-form-input"
                    value={restaurantName}
                    onChange={(e) => setRestaurantName(e.target.value)}
                    placeholder="Contoh: RM Padang Sederhana"
                    required
                  />
                </div>
                {fieldErrors.restaurant_name && (
                  <div style={{ color: '#b91c1c', fontSize: 12, marginTop: 4 }}>{fieldErrors.restaurant_name[0]}</div>
                )}
              </div>

              <div className="sf-form-group">
                <label className="sf-form-label sf-form-label-required">Jenis Usaha</label>
                <select
                  className="sf-select"
                  style={{ width: '100%' }}
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value)}
                  required
                >
                  <option value="restoran">Restoran</option>
                  <option value="kafe">Kafe / Coffee Shop</option>
                  <option value="katering">Katering</option>
                  <option value="hotel">Hotel / Hospitality</option>
                  <option value="lainnya">Lainnya</option>
                </select>
              </div>

              <div className="sf-form-group">
                <label className="sf-form-label sf-form-label-required">Alamat Lengkap Pengiriman</label>
                <textarea
                  className="sf-form-textarea"
                  rows={3}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Jalan, nomor, kecamatan, patokan pengiriman..."
                  required
                />
              </div>

              <div className="sf-form-group">
                <label className="sf-form-label sf-form-label-required">Kota / Kabupaten</label>
                <input
                  type="text"
                  className="sf-form-input"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Contoh: Jakarta Selatan"
                  required
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
                <button type="button" className="sf-btn sf-btn--primary" onClick={handleNext}>
                  <span>Lanjutkan</span>
                  <ArrowRight size={15} />
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="sf-form-group">
                <label className="sf-form-label sf-form-label-required">Nama Lengkap Penanggung Jawab</label>
                <input
                  type="text"
                  className="sf-form-input"
                  value={picName}
                  onChange={(e) => setPicName(e.target.value)}
                  placeholder="Contoh: Budi Santoso"
                  required
                />
              </div>

              <div className="sf-form-group">
                <label className="sf-form-label sf-form-label-required">Jabatan</label>
                <input
                  type="text"
                  className="sf-form-input"
                  value={picPosition}
                  onChange={(e) => setPicPosition(e.target.value)}
                  placeholder="Contoh: Head Purchasing / Owner"
                  required
                />
              </div>

              <div className="sf-form-group">
                <label className="sf-form-label sf-form-label-required">Nomor Telepon / WhatsApp</label>
                <input
                  type="tel"
                  className="sf-form-input"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="Contoh: 081234567890"
                  required
                />
              </div>

              <div className="sf-form-group">
                <label className="sf-form-label">Dokumen / Foto Usaha (Opsional, JPG/PNG/PDF maks 2 MB)</label>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '10px 12px',
                    border: '1px dashed #94a3b8',
                    borderRadius: 8,
                    cursor: 'pointer',
                    backgroundColor: '#f8fafc',
                    fontSize: 13,
                    color: '#475569',
                  }}
                >
                  <FileUp size={16} color="#2563eb" />
                  <span>{documentFile ? documentFile.name : 'Pilih foto tempat usaha atau NIB (opsional)'}</span>
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.pdf"
                    style={{ display: 'none' }}
                    onChange={(e) => setDocumentFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }}>
                <button type="button" className="sf-btn sf-btn--secondary" onClick={() => setStep(1)}>
                  <ArrowLeft size={15} />
                  <span>Kembali</span>
                </button>
                <button type="button" className="sf-btn sf-btn--primary" onClick={handleNext}>
                  <span>Lanjutkan</span>
                  <ArrowRight size={15} />
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="sf-form-group">
                <label className="sf-form-label sf-form-label-required">Email Bisnis</label>
                <input
                  type="email"
                  className="sf-form-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={isResubmit}
                  placeholder="purchasing@restorananda.com"
                  required
                />
                {fieldErrors.email && (
                  <div style={{ color: '#b91c1c', fontSize: 12, marginTop: 4 }}>{fieldErrors.email[0]}</div>
                )}
              </div>

              <div className="sf-form-group">
                <label className={`sf-form-label ${isResubmit ? '' : 'sf-form-label-required'}`}>
                  Kata Sandi {isResubmit ? '(Kosongkan jika tidak ingin mengubah)' : '(Minimal 8 karakter)'}
                </label>
                <input
                  type="password"
                  className="sf-form-input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 8 karakter"
                  required={!isResubmit}
                  minLength={8}
                />
              </div>

              <div className="sf-form-group">
                <label className={`sf-form-label ${isResubmit ? '' : 'sf-form-label-required'}`}>
                  Konfirmasi Kata Sandi
                </label>
                <input
                  type="password"
                  className="sf-form-input"
                  value={passwordConfirmation}
                  onChange={(e) => setPasswordConfirmation(e.target.value)}
                  placeholder="Ulangi kata sandi"
                  required={!isResubmit || Boolean(password)}
                />
              </div>

              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 6,
                  backgroundColor: '#f0f9ff',
                  border: '1px solid #bae6fd',
                  fontSize: 12.5,
                  color: '#0369a1',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <ShieldCheck size={16} />
                <span>Akun Anda akan ditinjau oleh Admin sebelum diaktifkan.</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }}>
                <button
                  type="button"
                  className="sf-btn sf-btn--secondary"
                  onClick={() => setStep(2)}
                  disabled={isSubmitting}
                >
                  <ArrowLeft size={15} />
                  <span>Kembali</span>
                </button>
                <button type="submit" className="sf-btn sf-btn--primary" disabled={isSubmitting}>
                  {isSubmitting ? 'Mengirim...' : isResubmit ? 'Ajukan Ulang Pendaftaran' : 'Kirim Pendaftaran'}
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}

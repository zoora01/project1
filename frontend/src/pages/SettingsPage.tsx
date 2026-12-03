import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Lock,
  Monitor,
  Moon,
  Palette,
  Save,
  Store,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme, type ThemeMode } from '../contexts/ThemeContext';
import apiClient from '../lib/apiClient';
import PageHeader from '../components/common/PageHeader';
import Button from '../components/common/Button';
import { SkeletonCards } from '../components/common/Skeleton';

type SettingsTab = 'profile' | 'security' | 'restaurant' | 'company' | 'appearance';

export default function SettingsPage() {
  const { user, updateUser } = useAuth();
  const { themeMode, setThemeMode } = useTheme();
  const isAdmin = user?.role === 'ADMIN';
  const isRestaurant = user?.role === 'RESTAURANT';

  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');
  const [isLoading, setIsLoading] = useState(true);

  // Feedback
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  // Profile State
  const [profileName, setProfileName] = useState(user?.name || '');
  const [profilePhone, setProfilePhone] = useState(user?.phone_number || '');
  const [profileEmail, setProfileEmail] = useState(user?.email || '');
  const [savingProfile, setSavingProfile] = useState(false);

  // Security State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // Restaurant Data State
  const [restName, setRestName] = useState('');
  const [restPic, setRestPic] = useState('');
  const [restPosition, setRestPosition] = useState('');
  const [restAddress, setRestAddress] = useState('');
  const [restCity, setRestCity] = useState('');
  const [restPhone, setRestPhone] = useState('');
  const [savingRestaurant, setSavingRestaurant] = useState(false);

  // Company Data State (Admin)
  const [compName, setCompName] = useState('PT Wiragati Utama');
  const [compAddress, setCompAddress] = useState('');
  const [compCity, setCompCity] = useState('');
  const [compPhone, setCompPhone] = useState('');
  const [compEmail, setCompEmail] = useState('');
  const [compPic, setCompPic] = useState('');
  const [compBankName, setCompBankName] = useState('');
  const [compBankAccount, setCompBankAccount] = useState('');
  const [compBankHolder, setCompBankHolder] = useState('');
  const [savingCompany, setSavingCompany] = useState(false);

  useEffect(() => {
    setIsLoading(true);
    apiClient
      .get('/settings')
      .then((res) => {
        const data = res.data?.data;
        if (data?.user) {
          setProfileName(data.user.name || '');
          setProfilePhone(data.user.phone_number || '');
          setProfileEmail(data.user.email || '');
        }
        if (data?.restaurant) {
          setRestName(data.restaurant.name || '');
          setRestPic(data.restaurant.contact_person || '');
          setRestPosition(data.restaurant.pic_position || '');
          setRestAddress(data.restaurant.address || '');
          setRestCity(data.restaurant.city || '');
          setRestPhone(data.restaurant.phone_number || '');
        }
        if (data?.company) {
          setCompName(data.company.name || 'PT Wiragati Utama');
          setCompAddress(data.company.address || '');
          setCompCity(data.company.city || '');
          setCompPhone(data.company.phone_number || '');
          setCompEmail(data.company.email || '');
          setCompPic(data.company.contact_person || '');
          setCompBankName(data.company.bank_name || '');
          setCompBankAccount(data.company.bank_account_number || '');
          setCompBankHolder(data.company.bank_account_holder || '');
        }
      })
      .catch(() => {
        setErrorMsg('Gagal memuat data pengaturan.');
      })
      .finally(() => setIsLoading(false));
  }, []);

  const clearFeedback = () => {
    setSuccessMsg(null);
    setErrorMsg(null);
    setFieldErrors({});
  };

  const handleApiError = (err: any, fallback: string) => {
    const resData = err?.response?.data;
    if (resData?.errors) {
      setFieldErrors(resData.errors);
      const firstErr = Object.values(resData.errors)[0] as string[];
      setErrorMsg(firstErr?.[0] || resData.message || fallback);
    } else {
      setErrorMsg(resData?.message || fallback);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    clearFeedback();
    try {
      setSavingProfile(true);
      const res = await apiClient.put('/settings/profile', {
        name: profileName,
        phone_number: profilePhone,
      });
      if (res.data?.data) {
        updateUser(res.data.data);
      }
      setSuccessMsg(res.data?.message || 'Profil akun berhasil diperbarui.');
    } catch (err) {
      handleApiError(err, 'Gagal memperbarui profil.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePassword = async (e: FormEvent) => {
    e.preventDefault();
    clearFeedback();
    try {
      setSavingPassword(true);
      const res = await apiClient.put('/settings/password', {
        current_password: currentPassword,
        password: newPassword,
        password_confirmation: confirmPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccessMsg(res.data?.message || 'Kata sandi berhasil diperbarui.');
    } catch (err) {
      handleApiError(err, 'Gagal mengganti kata sandi.');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSaveRestaurant = async (e: FormEvent) => {
    e.preventDefault();
    clearFeedback();
    try {
      setSavingRestaurant(true);
      const res = await apiClient.put('/settings/restaurant', {
        name: restName,
        contact_person: restPic,
        pic_position: restPosition,
        address: restAddress,
        city: restCity,
        phone_number: restPhone,
      });
      if (res.data?.data?.user) {
        updateUser(res.data.data.user);
      }
      setSuccessMsg(res.data?.message || 'Data restoran berhasil diperbarui.');
    } catch (err) {
      handleApiError(err, 'Gagal memperbarui data restoran.');
    } finally {
      setSavingRestaurant(false);
    }
  };

  const handleSaveCompany = async (e: FormEvent) => {
    e.preventDefault();
    clearFeedback();
    try {
      setSavingCompany(true);
      const res = await apiClient.put('/settings/company', {
        name: compName,
        address: compAddress,
        city: compCity,
        phone_number: compPhone,
        email: compEmail,
        contact_person: compPic,
        bank_name: compBankName,
        bank_account_number: compBankAccount,
        bank_account_holder: compBankHolder,
      });
      window.dispatchEvent(new CustomEvent('sf-company-updated', { detail: res.data?.data }));
      setSuccessMsg(res.data?.message || 'Data perusahaan berhasil diperbarui.');
    } catch (err) {
      handleApiError(err, 'Gagal memperbarui data perusahaan.');
    } finally {
      setSavingCompany(false);
    }
  };

  const renderFieldError = (key: string) =>
    fieldErrors[key]?.[0] ? (
      <span className="sf-form-error">{fieldErrors[key][0]}</span>
    ) : null;

  return (
    <div className="sf-page">
      <PageHeader
        title="Pengaturan Akun &amp; Sistem"
        subtitle="Kelola informasi profil, keamanan kata sandi, serta data usaha Anda."
      />

      {/* Segmented Tabs */}
      <div className="sf-tabs">
        <button
          type="button"
          className={`sf-tab-btn ${activeTab === 'profile' ? 'sf-tab-btn--active' : ''}`}
          onClick={() => {
            clearFeedback();
            setActiveTab('profile');
          }}
        >
          <UserIcon size={15} />
          <span>Profil</span>
        </button>

        <button
          type="button"
          className={`sf-tab-btn ${activeTab === 'security' ? 'sf-tab-btn--active' : ''}`}
          onClick={() => {
            clearFeedback();
            setActiveTab('security');
          }}
        >
          <Lock size={15} />
          <span>Keamanan</span>
        </button>

        {isRestaurant && (
          <button
            type="button"
            className={`sf-tab-btn ${activeTab === 'restaurant' ? 'sf-tab-btn--active' : ''}`}
            onClick={() => {
              clearFeedback();
              setActiveTab('restaurant');
            }}
          >
            <Store size={15} />
            <span>Data Restoran</span>
          </button>
        )}

        {isAdmin && (
          <button
            type="button"
            className={`sf-tab-btn ${activeTab === 'company' ? 'sf-tab-btn--active' : ''}`}
            onClick={() => {
              clearFeedback();
              setActiveTab('company');
            }}
          >
            <Building2 size={15} />
            <span>Data Perusahaan</span>
          </button>
        )}

        <button
          type="button"
          className={`sf-tab-btn ${activeTab === 'appearance' ? 'sf-tab-btn--active' : ''}`}
          onClick={() => {
            clearFeedback();
            setActiveTab('appearance');
          }}
        >
          <Palette size={15} />
          <span>Tampilan</span>
        </button>
      </div>

      {/* Feedback Banners */}
      {successMsg && (
        <div
          className="sf-alert-card"
          style={{
            backgroundColor: '#ecfdf5',
            borderColor: '#a7f3d0',
            color: '#065f46',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
          role="status"
        >
          <CheckCircle2 size={18} />
          <span style={{ fontWeight: 600, fontSize: 13.5 }}>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="sf-alert-card sf-alert-card--error" role="alert">
          <div className="sf-alert-card__content">
            <div className="sf-alert-card__title">Periksa Isian</div>
            <div className="sf-alert-card__message">{errorMsg}</div>
          </div>
        </div>
      )}

      {isLoading ? (
        <SkeletonCards cards={2} />
      ) : (
        <>
          {/* TAB 1: PROFIL */}
          {activeTab === 'profile' && (
            <div className="sf-card" style={{ maxWidth: 680 }}>
              <h2 className="sf-section-title" style={{ marginBottom: 4 }}>
                Profil Pengguna
              </h2>
              <p style={{ fontSize: 13, color: 'var(--sf-text-muted)', marginBottom: 20 }}>
                Perbarui nama lengkap dan nomor telepon akun Anda. Email tidak dapat diubah.
              </p>

              <form onSubmit={handleSaveProfile} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="sf-form-group">
                  <label className="sf-form-label sf-form-label-required" htmlFor="set-name">
                    Nama Lengkap
                  </label>
                  <input
                    id="set-name"
                    type="text"
                    className="sf-form-input"
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    required
                  />
                  {renderFieldError('name')}
                </div>

                <div className="sf-form-group">
                  <label className="sf-form-label sf-form-label-required" htmlFor="set-phone">
                    Nomor Telepon / WhatsApp
                  </label>
                  <input
                    id="set-phone"
                    type="text"
                    className="sf-form-input"
                    value={profilePhone}
                    onChange={(e) => setProfilePhone(e.target.value)}
                    required
                  />
                  {renderFieldError('phone_number')}
                </div>

                <div className="sf-form-group">
                  <label className="sf-form-label" htmlFor="set-email">
                    Email Akun
                  </label>
                  <input
                    id="set-email"
                    type="email"
                    className="sf-form-input"
                    value={profileEmail}
                    disabled
                    style={{ backgroundColor: 'var(--sf-surface-well)', color: 'var(--sf-text-muted)' }}
                  />
                  <span className="sf-form-help">Email hanya tampil dan tidak dapat diubah.</span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
                  <Button
                    type="submit"
                    variant="primary"
                    icon={<Save size={15} />}
                    loading={savingProfile}
                    loadingText="Memproses..."
                  >
                    Simpan Profil
                  </Button>
                </div>
              </form>
            </div>
          )}

          {/* TAB 2: KEAMANAN */}
          {activeTab === 'security' && (
            <div className="sf-card" style={{ maxWidth: 680 }}>
              <h2 className="sf-section-title" style={{ marginBottom: 4 }}>
                Keamanan &amp; Kata Sandi
              </h2>
              <p style={{ fontSize: 13, color: 'var(--sf-text-muted)', marginBottom: 20 }}>
                Masukkan kata sandi lama Anda untuk menetapkan kata sandi baru (minimal 8 karakter).
              </p>

              <form onSubmit={handleSavePassword} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="sf-form-group">
                  <label className="sf-form-label sf-form-label-required" htmlFor="set-cur-pwd">
                    Kata Sandi Lama
                  </label>
                  <input
                    id="set-cur-pwd"
                    type="password"
                    className="sf-form-input"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    required
                  />
                  {renderFieldError('current_password')}
                </div>

                <div className="sf-form-group">
                  <label className="sf-form-label sf-form-label-required" htmlFor="set-new-pwd">
                    Kata Sandi Baru
                  </label>
                  <input
                    id="set-new-pwd"
                    type="password"
                    className="sf-form-input"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimal 8 karakter"
                    required
                  />
                  {renderFieldError('password')}
                </div>

                <div className="sf-form-group">
                  <label className="sf-form-label sf-form-label-required" htmlFor="set-conf-pwd">
                    Konfirmasi Kata Sandi Baru
                  </label>
                  <input
                    id="set-conf-pwd"
                    type="password"
                    className="sf-form-input"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
                  <Button
                    type="submit"
                    variant="primary"
                    icon={<Lock size={15} />}
                    loading={savingPassword}
                    loadingText="Memproses..."
                  >
                    Simpan Kata Sandi
                  </Button>
                </div>
              </form>
            </div>
          )}

          {/* TAB 3: DATA RESTORAN */}
          {activeTab === 'restaurant' && isRestaurant && (
            <div className="sf-card" style={{ maxWidth: 760 }}>
              <h2 className="sf-section-title" style={{ marginBottom: 4 }}>
                Data Usaha &amp; Pengiriman Restoran
              </h2>
              <p style={{ fontSize: 13, color: 'var(--sf-text-muted)', marginBottom: 20 }}>
                Alamat pengiriman utama akan terisi otomatis saat Anda melakukan checkout pesanan.
              </p>

              <form onSubmit={handleSaveRestaurant} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="sf-form-grid">
                  <div className="sf-form-group sf-form-full">
                    <label className="sf-form-label sf-form-label-required" htmlFor="rest-name">
                      Nama Restoran / Usaha
                    </label>
                    <input
                      id="rest-name"
                      type="text"
                      className="sf-form-input"
                      value={restName}
                      onChange={(e) => setRestName(e.target.value)}
                      required
                    />
                    {renderFieldError('name')}
                  </div>

                  <div className="sf-form-group">
                    <label className="sf-form-label sf-form-label-required" htmlFor="rest-pic">
                      Nama Penanggung Jawab (PIC)
                    </label>
                    <input
                      id="rest-pic"
                      type="text"
                      className="sf-form-input"
                      value={restPic}
                      onChange={(e) => setRestPic(e.target.value)}
                      required
                    />
                    {renderFieldError('contact_person')}
                  </div>

                  <div className="sf-form-group">
                    <label className="sf-form-label sf-form-label-required" htmlFor="rest-pos">
                      Jabatan Penanggung Jawab
                    </label>
                    <input
                      id="rest-pos"
                      type="text"
                      className="sf-form-input"
                      value={restPosition}
                      onChange={(e) => setRestPosition(e.target.value)}
                      required
                    />
                    {renderFieldError('pic_position')}
                  </div>

                  <div className="sf-form-group">
                    <label className="sf-form-label sf-form-label-required" htmlFor="rest-city">
                      Kota
                    </label>
                    <input
                      id="rest-city"
                      type="text"
                      className="sf-form-input"
                      value={restCity}
                      onChange={(e) => setRestCity(e.target.value)}
                      required
                    />
                    {renderFieldError('city')}
                  </div>

                  <div className="sf-form-group">
                    <label className="sf-form-label sf-form-label-required" htmlFor="rest-phone">
                      Nomor Telepon Restoran
                    </label>
                    <input
                      id="rest-phone"
                      type="text"
                      className="sf-form-input"
                      value={restPhone}
                      onChange={(e) => setRestPhone(e.target.value)}
                      required
                    />
                    {renderFieldError('phone_number')}
                  </div>

                  <div className="sf-form-group sf-form-full">
                    <label className="sf-form-label sf-form-label-required" htmlFor="rest-addr">
                      Alamat Pengiriman Utama
                    </label>
                    <textarea
                      id="rest-addr"
                      className="sf-form-textarea"
                      value={restAddress}
                      onChange={(e) => setRestAddress(e.target.value)}
                      required
                    />
                    {renderFieldError('address')}
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
                  <Button
                    type="submit"
                    variant="primary"
                    icon={<Save size={15} />}
                    loading={savingRestaurant}
                    loadingText="Memproses..."
                  >
                    Simpan Data Restoran
                  </Button>
                </div>
              </form>
            </div>
          )}

          {/* TAB 4: DATA PERUSAHAAN (ADMIN ONLY) */}
          {activeTab === 'company' && isAdmin && (
            <div className="sf-card" style={{ maxWidth: 760 }}>
              <h2 className="sf-section-title" style={{ marginBottom: 4 }}>
                Data Perusahaan Pemasok Utama
              </h2>
              <p style={{ fontSize: 13, color: 'var(--sf-text-muted)', marginBottom: 20 }}>
                Informasi ini digunakan di header, sidebar, halaman masuk, dokumen PDF/Excel Purchase Order, serta surat jalan.
              </p>

              <form onSubmit={handleSaveCompany} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="sf-form-grid">
                  <div className="sf-form-group sf-form-full">
                    <label className="sf-form-label sf-form-label-required" htmlFor="comp-name">
                      Nama Perusahaan
                    </label>
                    <input
                      id="comp-name"
                      type="text"
                      className="sf-form-input"
                      value={compName}
                      onChange={(e) => setCompName(e.target.value)}
                      required
                    />
                    {renderFieldError('name')}
                  </div>

                  <div className="sf-form-group">
                    <label className="sf-form-label sf-form-label-required" htmlFor="comp-phone">
                      Telepon Perusahaan
                    </label>
                    <input
                      id="comp-phone"
                      type="text"
                      className="sf-form-input"
                      value={compPhone}
                      onChange={(e) => setCompPhone(e.target.value)}
                      required
                    />
                    {renderFieldError('phone_number')}
                  </div>

                  <div className="sf-form-group">
                    <label className="sf-form-label" htmlFor="comp-email">
                      Email Perusahaan
                    </label>
                    <input
                      id="comp-email"
                      type="email"
                      className="sf-form-input"
                      value={compEmail}
                      onChange={(e) => setCompEmail(e.target.value)}
                    />
                    {renderFieldError('email')}
                  </div>

                  <div className="sf-form-group">
                    <label className="sf-form-label" htmlFor="comp-city">
                      Kota
                    </label>
                    <input
                      id="comp-city"
                      type="text"
                      className="sf-form-input"
                      value={compCity}
                      onChange={(e) => setCompCity(e.target.value)}
                    />
                    {renderFieldError('city')}
                  </div>

                  <div className="sf-form-group">
                    <label className="sf-form-label" htmlFor="comp-pic">
                      Kontak Penanggung Jawab
                    </label>
                    <input
                      id="comp-pic"
                      type="text"
                      className="sf-form-input"
                      value={compPic}
                      onChange={(e) => setCompPic(e.target.value)}
                    />
                    {renderFieldError('contact_person')}
                  </div>

                  <div className="sf-form-group sf-form-full">
                    <label className="sf-form-label sf-form-label-required" htmlFor="comp-addr">
                      Alamat Perusahaan
                    </label>
                    <textarea
                      id="comp-addr"
                      className="sf-form-textarea"
                      value={compAddress}
                      onChange={(e) => setCompAddress(e.target.value)}
                      required
                    />
                    {renderFieldError('address')}
                  </div>

                  <div className="sf-form-group">
                    <label className="sf-form-label" htmlFor="comp-bank">
                      Nama Bank
                    </label>
                    <input
                      id="comp-bank"
                      type="text"
                      className="sf-form-input"
                      value={compBankName}
                      onChange={(e) => setCompBankName(e.target.value)}
                    />
                  </div>

                  <div className="sf-form-group">
                    <label className="sf-form-label" htmlFor="comp-acc">
                      Nomor Rekening
                    </label>
                    <input
                      id="comp-acc"
                      type="text"
                      className="sf-form-input"
                      value={compBankAccount}
                      onChange={(e) => setCompBankAccount(e.target.value)}
                    />
                  </div>

                  <div className="sf-form-group sf-form-full">
                    <label className="sf-form-label" htmlFor="comp-holder">
                      Atas Nama Rekening
                    </label>
                    <input
                      id="comp-holder"
                      type="text"
                      className="sf-form-input"
                      value={compBankHolder}
                      onChange={(e) => setCompBankHolder(e.target.value)}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
                  <Button
                    type="submit"
                    variant="primary"
                    icon={<Save size={15} />}
                    loading={savingCompany}
                    loadingText="Memproses..."
                  >
                    Simpan Data Perusahaan
                  </Button>
                </div>
              </form>
            </div>
          )}

          {/* TAB 5: TAMPILAN */}
          {activeTab === 'appearance' && (
            <div className="sf-card" style={{ maxWidth: 680 }}>
              <h2 className="sf-section-title" style={{ marginBottom: 4 }}>
                Tampilan &amp; Tema Aplikasi
              </h2>
              <p style={{ fontSize: 13, color: 'var(--sf-text-muted)', marginBottom: 20 }}>
                Pilih tema warna yang nyaman untuk penggunaan sehari-hari. Pilihan tersimpan otomatis di peramban Anda.
              </p>

              <div className="sf-stats-grid--3">
                {(
                  [
                    {
                      id: 'light',
                      label: 'Terang',
                      desc: 'Latar hangat terang dengan aksen hijau segar',
                      icon: <Sun size={18} />,
                    },
                    {
                      id: 'dark',
                      label: 'Gelap',
                      desc: 'Latar hijau gelap nyaman untuk mata',
                      icon: <Moon size={18} />,
                    },
                    {
                      id: 'system',
                      label: 'Ikuti Sistem',
                      desc: 'Menyesuaikan pengaturan tema perangkat',
                      icon: <Monitor size={18} />,
                    },
                  ] as { id: ThemeMode; label: string; desc: string; icon: ReactNode }[]
                ).map((opt) => {
                  const selected = themeMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setThemeMode(opt.id)}
                      style={{
                        textAlign: 'left',
                        padding: 16,
                        borderRadius: '0.75rem',
                        border: selected
                          ? '2px solid var(--sf-primary)'
                          : '1px solid var(--sf-border)',
                        backgroundColor: selected ? 'var(--sf-surface-low)' : 'var(--sf-surface)',
                        color: 'var(--sf-text-primary)',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                        fontFamily: 'inherit',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ color: selected ? 'var(--sf-primary)' : 'var(--sf-text-secondary)' }}>
                          {opt.icon}
                        </span>
                        {selected && <CheckCircle2 size={16} color="var(--sf-primary)" />}
                      </div>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>{opt.label}</div>
                      <div style={{ fontSize: 12, color: 'var(--sf-text-muted)', lineHeight: 1.4 }}>
                        {opt.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}


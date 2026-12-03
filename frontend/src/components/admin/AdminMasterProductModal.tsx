import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Image as ImageIcon, RefreshCw, Trash2, UploadCloud } from 'lucide-react';
import Modal from '../common/Modal';
import apiClient from '../../lib/apiClient';
import type { Category, MasterProduct, PerishabilityLevel } from '../../types/product';

interface Props {
  product: MasterProduct | null;
  categories: Category[];
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];

export default function AdminMasterProductModal({
  product,
  categories,
  isOpen,
  onClose,
  onSuccess,
}: Props) {
  const isEditing = Boolean(product);

  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState<number | ''>('');
  const [defaultUnit, setDefaultUnit] = useState('Kg');
  const [perishability, setPerishability] = useState<PerishabilityLevel>('medium');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);

  // Product Image States
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [removeExistingImage, setRemoveExistingImage] = useState(false);
  const [fileValidationError, setFileValidationError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Reset form when modal opens or target product changes
  useEffect(() => {
    // Revoke previous blob URL if exists
    if (previewUrl && previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl);
    }

    if (product) {
      setName(product.name);
      setCategoryId(product.category_id);
      setDefaultUnit(product.default_unit);
      setPerishability(product.perishability);
      setDescription(product.description || '');
      setIsActive(product.is_active);
      setPreviewUrl(product.image_url || null);
      setImageFile(null);
      setRemoveExistingImage(false);
      setFileValidationError(null);
      setErrorMessage(null);
    } else {
      setName('');
      setCategoryId(categories.length > 0 ? categories[0].id : '');
      setDefaultUnit('Kg');
      setPerishability('medium');
      setDescription('');
      setIsActive(true);
      setPreviewUrl(null);
      setImageFile(null);
      setRemoveExistingImage(false);
      setFileValidationError(null);
      setErrorMessage(null);
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [product, categories, isOpen]);

  // Clean up object URL when component unmounts
  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Reset previous validation error
    setFileValidationError(null);

    // Validate MIME type & file extension
    const extension = '.' + file.name.split('.').pop()?.toLowerCase();
    const isValidType =
      ALLOWED_MIME_TYPES.includes(file.type.toLowerCase()) ||
      ALLOWED_EXTENSIONS.includes(extension);

    if (!isValidType) {
      setFileValidationError(
        'Format gambar tidak didukung. Harap pilih file JPG, JPEG, PNG, atau WebP.'
      );
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    // Validate size (max 2 MB)
    if (file.size > MAX_FILE_SIZE_BYTES) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
      setFileValidationError(
        `Ukuran file terlalu besar (${sizeMb} MB). Maksimal ukuran file adalah 2 MB.`
      );
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    // Revoke previous blob if exists
    if (previewUrl && previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl);
    }

    const objectUrl = URL.createObjectURL(file);
    setImageFile(file);
    setPreviewUrl(objectUrl);
    setRemoveExistingImage(false);
  };

  const handleTriggerPicker = () => {
    setFileValidationError(null);
    fileInputRef.current?.click();
  };

  const handleRemoveImage = () => {
    if (previewUrl && previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl);
    }
    setImageFile(null);
    setPreviewUrl(null);
    setFileValidationError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }

    if (isEditing && product?.image_url) {
      setRemoveExistingImage(true);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim()) {
      setErrorMessage('Nama master produk wajib diisi.');
      return;
    }

    if (!categoryId) {
      setErrorMessage('Pilih kategori produk.');
      return;
    }

    if (!defaultUnit.trim()) {
      setErrorMessage('Satuan default produk wajib diisi.');
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMessage(null);

      const formData = new FormData();
      formData.append('name', name.trim());
      formData.append('category_id', String(categoryId));
      formData.append('default_unit', defaultUnit.trim());
      formData.append('perishability', perishability);
      if (description.trim()) {
        formData.append('description', description.trim());
      }
      formData.append('is_active', isActive ? '1' : '0');

      if (imageFile) {
        formData.append('image', imageFile);
      } else if (removeExistingImage) {
        formData.append('remove_image', '1');
      }

      if (isEditing && product) {
        formData.append('_method', 'PUT');
        await apiClient.post(`/admin/products/${product.id}`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      } else {
        await apiClient.post('/admin/products', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      const respData = err.response?.data;
      const msg =
        respData?.errors?.image?.[0] ||
        respData?.message ||
        'Gagal menyimpan data master produk.';
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Ubah Data Master Produk' : 'Tambah Master Produk Baru'}
      size="lg"
      footer={
        <>
          <button
            type="button"
            className="sf-btn sf-btn--secondary"
            onClick={onClose}
            disabled={isSubmitting}
          >
            Batal
          </button>
          <button
            type="button"
            className="sf-btn sf-btn--primary"
            onClick={handleSubmit}
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <>
                <span className="sf-btn-spinner" aria-hidden="true" />
                Menyimpan...
              </>
            ) : isEditing ? (
              'Simpan Perubahan'
            ) : (
              'Tambah Master Produk'
            )}
          </button>
        </>
      }
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {errorMessage && (
          <div className="sf-login-error" role="alert">
            <AlertCircle size={16} style={{ flexShrink: 0 }} />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* ── BAGIAN: GAMBAR PRODUK ────────────────────────────────────────── */}
        <div
          className="sf-product-image-upload-section"
          style={{
            padding: '16px',
            backgroundColor: '#f8fafc',
            border: '1px solid var(--sf-border)',
            borderRadius: 'var(--sf-radius)',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label className="sf-form-label" style={{ margin: 0, fontWeight: 700, fontSize: '13px' }}>
              Gambar Produk <span style={{ fontWeight: 400, color: 'var(--sf-text-muted)' }}>(Opsional)</span>
            </label>
            <span style={{ fontSize: '11.5px', color: 'var(--sf-text-muted)' }}>
              Maks. 2 MB • JPG, JPEG, PNG, WebP
            </span>
          </div>

          {/* Hidden File Input */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/jpg"
            onChange={handleFileChange}
            style={{ display: 'none' }}
            disabled={isSubmitting}
          />

          <div
            style={{
              display: 'flex',
              gap: '16px',
              alignItems: 'center',
              flexWrap: 'wrap',
            }}
          >
            {/* Area Preview Gambar */}
            <div
              style={{
                width: 140,
                height: 140,
                borderRadius: '8px',
                border: previewUrl ? '1px solid #cbd5e1' : '2px dashed #cbd5e1',
                backgroundColor: previewUrl ? '#f8fafc' : '#f1f5f9',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
                position: 'relative',
                flexShrink: 0,
                padding: previewUrl ? '6px' : '0',
              }}
            >
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Preview Gambar Produk"
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'contain',
                    display: 'block',
                  }}
                />
              ) : (
                <div style={{ textAlign: 'center', color: '#94a3b8', padding: '6px' }}>
                  <ImageIcon size={38} style={{ margin: '0 auto 4px', display: 'block' }} />
                  <span style={{ fontSize: '11px', fontWeight: 600 }}>Tanpa Foto</span>
                </div>
              )}
            </div>

            {/* Aksi & Keterangan File */}
            <div style={{ flex: 1, minWidth: '200px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {previewUrl ? (
                <>
                  <div style={{ fontSize: '12px', color: 'var(--sf-text-secondary)' }}>
                    {imageFile ? (
                      <div>
                        <strong style={{ color: 'var(--sf-text-primary)' }}>{imageFile.name}</strong>
                        <span style={{ color: 'var(--sf-text-muted)', marginLeft: 6 }}>
                          ({(imageFile.size / 1024).toFixed(0)} KB)
                        </span>
                      </div>
                    ) : (
                      <span>Gambar produk saat ini tersimpan di server.</span>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="sf-btn sf-btn--secondary sf-btn--sm"
                      onClick={handleTriggerPicker}
                      disabled={isSubmitting}
                      title="Pilih gambar lain dari komputer"
                    >
                      <RefreshCw size={13} />
                      <span>Ganti Gambar</span>
                    </button>
                    <button
                      type="button"
                      className="sf-btn sf-btn--secondary sf-btn--sm"
                      onClick={handleRemoveImage}
                      disabled={isSubmitting}
                      style={{ color: 'var(--sf-error-text)', borderColor: 'var(--sf-error-border)' }}
                      title="Hapus gambar produk"
                    >
                      <Trash2 size={13} />
                      <span>Hapus Gambar</span>
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p style={{ margin: 0, fontSize: '12px', color: 'var(--sf-text-secondary)', lineHeight: 1.4 }}>
                    Tambahkan foto produk komoditas asli untuk meningkatkan kejelasan visual pada katalog restoran dan PO.
                  </p>
                  <div>
                    <button
                      type="button"
                      className="sf-btn sf-btn--secondary sf-btn--sm"
                      onClick={handleTriggerPicker}
                      disabled={isSubmitting}
                    >
                      <UploadCloud size={14} />
                      <span>Pilih Gambar dari Komputer</span>
                    </button>
                  </div>
                </>
              )}

              {/* Pesan Validasi File Jika Tidak Sesuai */}
              {fileValidationError && (
                <div
                  role="alert"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    color: 'var(--sf-error-text)',
                    fontSize: '11.5px',
                    fontWeight: 500,
                    marginTop: '2px',
                  }}
                >
                  <AlertCircle size={14} style={{ flexShrink: 0 }} />
                  <span>{fileValidationError}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ── FORM FIELDS DETAIL PRODUK ────────────────────────────────────── */}
        <div className="sf-form-grid">
          <div className="sf-form-group sf-form-full">
            <label className="sf-form-label sf-form-label-required" htmlFor="mp_name">
              Nama Komoditas / Produk
            </label>
            <input
              id="mp_name"
              type="text"
              className="sf-form-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Alpukat Mentega Super"
              required
              disabled={isSubmitting}
            />
          </div>

          <div className="sf-form-group">
            <label className="sf-form-label sf-form-label-required" htmlFor="mp_category">
              Kategori Komoditas
            </label>
            <select
              id="mp_category"
              className="sf-form-select"
              value={categoryId}
              onChange={(e) => setCategoryId(Number(e.target.value))}
              required
              disabled={isSubmitting}
            >
              <option value="">-- Pilih Kategori --</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sf-form-group">
            <label className="sf-form-label sf-form-label-required" htmlFor="mp_unit">
              Satuan Standar (Default Unit)
            </label>
            <input
              id="mp_unit"
              type="text"
              className="sf-form-input"
              value={defaultUnit}
              onChange={(e) => setDefaultUnit(e.target.value)}
              placeholder="Kg, Pack, Pcs, Ikat, Krg"
              required
              disabled={isSubmitting}
            />
          </div>

          <div className="sf-form-group">
            <label className="sf-form-label sf-form-label-required" htmlFor="mp_perishability">
              Tingkat Ketahanan (Perishability)
            </label>
            <select
              id="mp_perishability"
              className="sf-form-select"
              value={perishability}
              onChange={(e) => setPerishability(e.target.value as PerishabilityLevel)}
              required
              disabled={isSubmitting}
            >
              <option value="high">Tinggi (Cepat Rusak / Fresh Produce Harian)</option>
              <option value="medium">Sedang (Tahan Simpan Beberapa Hari)</option>
              <option value="low">Rendah (Tahan Simpan Lama / Bahan Pokok)</option>
            </select>
          </div>

          <div className="sf-form-group sf-form-full">
            <label className="sf-form-label" htmlFor="mp_desc">
              Deskripsi & Spesifikasi Standar
            </label>
            <textarea
              id="mp_desc"
              className="sf-form-textarea"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Penjelasan deskriptif mengenai komoditas untuk acuan pengadaan restoran..."
              rows={2}
              disabled={isSubmitting}
            />
          </div>

          <div className="sf-form-group sf-form-full">
            <label className="sf-checkbox-label">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                disabled={isSubmitting}
              />
              <span>Aktif di Master Katalog (Dapat dipilih oleh supplier untuk dipasok)</span>
            </label>
          </div>
        </div>
      </form>
    </Modal>
  );
}

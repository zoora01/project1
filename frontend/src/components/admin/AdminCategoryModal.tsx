import React, { useEffect, useState } from 'react';
import Modal from '../common/Modal';
import apiClient from '../../lib/apiClient';
import type { Category } from '../../types/product';

interface Props {
  category: Category | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function AdminCategoryModal({ category, isOpen, onClose, onSuccess }: Props) {
  const isEditing = Boolean(category);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [icon, setIcon] = useState('Package');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (category) {
      setName(category.name);
      setSlug(category.slug);
      setIcon(category.icon || 'Package');
      setDescription(category.description || '');
      setIsActive(category.is_active);
      setErrorMessage(null);
    } else {
      setName('');
      setSlug('');
      setIcon('Package');
      setDescription('');
      setIsActive(true);
      setErrorMessage(null);
    }
  }, [category, isOpen]);

  const handleNameChange = (val: string) => {
    setName(val);
    if (!isEditing) {
      // auto slugify
      setSlug(
        val
          .toLowerCase()
          .replace(/[^\w ]+/g, '')
          .replace(/ +/g, '-')
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim()) {
      setErrorMessage('Nama kategori wajib diisi.');
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMessage(null);

      const payload = {
        name: name.trim(),
        slug: slug.trim() || undefined,
        icon: icon.trim() || undefined,
        description: description.trim() || null,
        is_active: isActive,
      };

      if (isEditing && category) {
        await apiClient.put(`/admin/categories/${category.id}`, payload);
      } else {
        await apiClient.post('/admin/categories', payload);
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Gagal menyimpan data kategori.';
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Ubah Data Kategori Komoditas' : 'Tambah Kategori Komoditas Baru'}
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
              'Tambah Kategori'
            )}
          </button>
        </>
      }
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {errorMessage && (
          <div className="sf-login-error" role="alert">
            {errorMessage}
          </div>
        )}

        <div className="sf-form-group">
          <label className="sf-form-label sf-form-label-required" htmlFor="cat_name">
            Nama Kategori
          </label>
          <input
            id="cat_name"
            type="text"
            className="sf-form-input"
            value={name}
            onChange={(e) => handleNameChange(e.target.value)}
            placeholder="Contoh: Aneka Buah Segar"
            required
            disabled={isSubmitting}
          />
        </div>

        <div className="sf-form-grid">
          <div className="sf-form-group">
            <label className="sf-form-label" htmlFor="cat_slug">
              Slug URL / Identifier
            </label>
            <input
              id="cat_slug"
              type="text"
              className="sf-form-input"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="aneka-buah-segar"
              disabled={isSubmitting}
            />
          </div>

          <div className="sf-form-group">
            <label className="sf-form-label" htmlFor="cat_icon">
              Nama Icon Lucide
            </label>
            <input
              id="cat_icon"
              type="text"
              className="sf-form-input"
              value={icon}
              onChange={(e) => setIcon(e.target.value)}
              placeholder="Contoh: Apple, Leaf, Layers, Flame, Beef, Package"
              disabled={isSubmitting}
            />
          </div>

          <div className="sf-form-group sf-form-full">
            <label className="sf-form-label" htmlFor="cat_desc">
              Deskripsi Kategori
            </label>
            <textarea
              id="cat_desc"
              className="sf-form-textarea"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Deskripsi singkat jenis komoditas yang dicakup..."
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
              <span>Kategori Aktif</span>
            </label>
          </div>
        </div>
      </form>
    </Modal>
  );
}

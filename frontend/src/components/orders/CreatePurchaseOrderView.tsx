import { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Calendar,
  MapPin,
  Minus,
  Package,
  Plus,
  Search,
  Send,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import apiClient from '../../lib/apiClient';
import {
  formatCurrency,
  formatQuantity,
} from '../../lib/formatters';
import {
  clearCart as clearLocalCart,
  getCart,
  saveCart,
} from '../../lib/cartStorage';
import CommodityCard from '../catalog/CommodityCard';
import CommodityImage from '../catalog/CommodityImage';
import type { CartItem } from '../../types/order';
import type { SupplierProduct } from '../../types/product';

interface Props {
  onBack: () => void;
  onOrderCreated: (poNumber: string) => void;
  preselectedProduct?: SupplierProduct | null;
}

export default function CreatePurchaseOrderView({
  onBack,
  onOrderCreated,
  preselectedProduct,
}: Props) {
  const { user } = useAuth();

  // Cart state initialized from localStorage
  const [cartItems, setCartItems] = useState<CartItem[]>(() => getCart(user?.id));
  const [activeSupplierId, setActiveSupplierId] = useState<number | null>(() => {
    const initial = getCart(user?.id);
    return initial.length > 0 ? initial[0].supplier_id : null;
  });
  const [activeSupplierName, setActiveSupplierName] = useState<string>(() => {
    const initial = getCart(user?.id);
    return initial.length > 0 ? initial[0].supplier_name || 'CV WIRAGATI UTAMA' : '';
  });

  // Keep localStorage synced whenever cartItems changes
  const updateCartState = (nextItems: CartItem[]) => {
    setCartItems(nextItems);
    saveCart(nextItems, user?.id);
    if (nextItems.length === 0) {
      setActiveSupplierId(null);
      setActiveSupplierName('');
    } else {
      setActiveSupplierId(nextItems[0].supplier_id);
      setActiveSupplierName(nextItems[0].supplier_name || 'CV WIRAGATI UTAMA');
    }
  };

  // Form fields
  const getMinDeliveryDate = () => {
    const today = new Date();
    return today.toISOString().split('T')[0];
  };

  const getTomorrowDeliveryDate = () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().split('T')[0];
  };

  const defaultDeliveryAddress =
    user?.restaurant?.address || (user?.restaurant as any)?.city
      ? [user?.restaurant?.address, (user?.restaurant as any)?.city].filter(Boolean).join(', ')
      : '';

  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState<string>(getTomorrowDeliveryDate());
  const [deliveryAddress, setDeliveryAddress] = useState<string>(defaultDeliveryAddress || '');
  const [deliveryNotes, setDeliveryNotes] = useState<string>('');
  const [createdPoSuccess, setCreatedPoSuccess] = useState<{ po_number: string; status: string } | null>(null);

  // Catalog search & selection
  const [catalogQuery, setCatalogQuery] = useState('');
  const [catalogResults, setCatalogResults] = useState<SupplierProduct[]>([]);
  const [isSearchingCatalog, setIsSearchingCatalog] = useState(false);

  // Submission state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<Record<string, string[]>>({});

  // Handle preselected product from catalog navigation
  useEffect(() => {
    if (preselectedProduct && preselectedProduct.is_active) {
      addItemToCart(preselectedProduct);
    }
  }, [preselectedProduct]);

  // Search catalog when query changes or on initial load
  useEffect(() => {
    const timer = setTimeout(() => {
      searchCatalog(catalogQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [catalogQuery, activeSupplierId]);

  const searchCatalog = async (query: string) => {
    try {
      setIsSearchingCatalog(true);
      const params: Record<string, any> = {
        per_page: 20,
      };
      if (query.trim()) params.q = query.trim();
      if (activeSupplierId) params.supplier_id = activeSupplierId;

      const res = await apiClient.get('/catalog', { params });
      setCatalogResults(res.data.data || []);
    } catch {
      // Ignore background search error
    } finally {
      setIsSearchingCatalog(false);
    }
  };

  const addItemToCart = (product: SupplierProduct, initialQty = 1) => {
    setErrorMessage(null);
    setValidationErrors({});

    // Check single-supplier constraint
    if (activeSupplierId !== null && activeSupplierId !== product.supplier_id) {
      setErrorMessage(
        `Satu Purchase Order hanya boleh berisi produk dari satu penyedia (${activeSupplierName}). Selesaikan atau kosongkan keranjang terlebih dahulu jika ingin memesan dari penyedia lain.`
      );
      return;
    }

    const productName = product.name || (product as any).product_name || 'Komoditas';
    const unitPrice = product.unit_price ?? (product as any).price ?? 0;

    const existing = cartItems.find((i) => i.supplier_product_id === product.id);
    let next: CartItem[];

    if (existing) {
      const nextQty = Math.round((existing.ordered_quantity + initialQty) * 100) / 100;
      next = cartItems.map((i) =>
        i.supplier_product_id === product.id ? { ...i, ordered_quantity: nextQty } : i
      );
    } else {
      const newItem: CartItem = {
        supplier_product_id: product.id,
        product_name: productName,
        sku: product.sku,
        category_name: product.category_name,
        category_slug: product.category_slug,
        image_url: product.image_url,
        unit_price: unitPrice,
        unit: product.unit,
        ordered_quantity: initialQty > 0 ? initialQty : 1,
        available_stock: product.available_stock,
        supplier_id: product.supplier_id,
        supplier_name: product.supplier_name,
      };
      next = [...cartItems, newItem];
    }

    updateCartState(next);
  };

  const updateQuantity = (supplierProductId: number, newQty: number) => {
    setErrorMessage(null);
    if (isNaN(newQty) || newQty <= 0) return;

    const rounded = Math.round(newQty * 100) / 100;
    const next = cartItems.map((item) =>
      item.supplier_product_id === supplierProductId
        ? { ...item, ordered_quantity: rounded }
        : item
    );
    updateCartState(next);
  };

  const updateItemNotes = (supplierProductId: number, notes: string) => {
    const next = cartItems.map((item) =>
      item.supplier_product_id === supplierProductId ? { ...item, item_notes: notes } : item
    );
    updateCartState(next);
  };

  const removeItem = (supplierProductId: number) => {
    const next = cartItems.filter((i) => i.supplier_product_id !== supplierProductId);
    updateCartState(next);
  };

  const handleClearCart = () => {
    updateCartState([]);
    clearLocalCart(user?.id);
    setErrorMessage(null);
  };

  // Calculations
  const subtotalAmount = cartItems.reduce(
    (sum, item) => sum + item.unit_price * item.ordered_quantity,
    0
  );
  const totalAmount = subtotalAmount;

  // Check if any item has requested quantity > available stock (for non-blocking warning)
  const itemsExceedingStock = cartItems.filter(
    (item) => item.ordered_quantity > item.available_stock
  );

  const handleCreateOrder = async (targetStatus: 'DRAFT' | 'SUBMITTED') => {
    setErrorMessage(null);
    setValidationErrors({});

    // Client-side validations
    if (cartItems.length === 0) {
      setErrorMessage('Keranjang pesanan masih kosong. Pilih minimal satu komoditas.');
      return;
    }

    for (const item of cartItems) {
      if (!item.ordered_quantity || item.ordered_quantity <= 0) {
        setErrorMessage(`Kuantitas untuk "${item.product_name}" harus lebih besar dari 0.`);
        return;
      }
    }

    if (!expectedDeliveryDate) {
      setErrorMessage('Tanggal pengiriman yang diharapkan wajib diisi.');
      return;
    }

    if (!deliveryAddress.trim()) {
      setErrorMessage('Alamat pengiriman restoran wajib diisi.');
      return;
    }

    const payload = {
      expected_delivery_date: expectedDeliveryDate,
      delivery_address: deliveryAddress.trim(),
      notes: deliveryNotes.trim() || undefined,
      status: targetStatus,
      items: cartItems.map((item) => ({
        supplier_product_id: item.supplier_product_id,
        ordered_quantity: item.ordered_quantity,
        item_notes: item.item_notes?.trim() || undefined,
      })),
    };

    try {
      setIsSubmitting(true);
      const res = await apiClient.post('/purchase-orders', payload);
      const createdPO = res.data.data;
      // Clear cart from local storage upon successful order creation
      clearLocalCart(user?.id);
      setCartItems([]);
      setCreatedPoSuccess({
        po_number: createdPO?.po_number || 'PO Baru',
        status: createdPO?.status || targetStatus,
      });
    } catch (err: any) {
      if (err.response?.status === 422 && err.response?.data?.errors) {
        setValidationErrors(err.response.data.errors);
        setErrorMessage(
          err.response.data.message || 'Validasi pesanan gagal. Periksa kembali isian formulir.'
        );
      } else {
        setErrorMessage(err.response?.data?.message || 'Terjadi kesalahan saat memproses pesanan.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (createdPoSuccess) {
    return (
      <div className="sf-page" style={{ maxWidth: 640, margin: '40px auto' }}>
        <div
          className="sf-card"
          style={{
            padding: '32px 28px',
            textAlign: 'center',
            border: '1px solid #bbf7d0',
            backgroundColor: '#f0fdf4',
          }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: '50%',
              backgroundColor: '#dcfce7',
              color: '#15803d',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 14,
            }}
          >
            <Send size={26} />
          </div>
          <h2 style={{ margin: '0 0 8px', fontSize: 20, fontWeight: 700, color: '#14532d' }}>
            Pesanan Berhasil Dikirim!
          </h2>
          <p style={{ margin: '0 0 18px', fontSize: 14, color: '#166534', lineHeight: 1.5 }}>
            Purchase Order{' '}
            <strong style={{ fontFamily: 'monospace', fontSize: 15 }}>
              {createdPoSuccess.po_number}
            </strong>{' '}
            telah tercatat di sistem dengan status{' '}
            <strong>
              {createdPoSuccess.status === 'CONFIRMED'
                ? 'Terkonfirmasi Otomatis'
                : 'Menunggu Konfirmasi'}
            </strong>
            .
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="sf-btn sf-btn-primary"
              style={{ padding: '10px 20px', fontSize: 14, fontWeight: 600 }}
              onClick={() => onOrderCreated(createdPoSuccess.po_number)}
            >
              Lihat Pesanan
            </button>
            <button
              type="button"
              className="sf-btn sf-btn--secondary"
              onClick={onBack}
            >
              Kembali ke Riwayat
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="sf-page">
      {/* Header */}
      <div className="sf-page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            type="button"
            className="sf-btn sf-btn--secondary sf-btn--sm"
            onClick={onBack}
            disabled={isSubmitting}
            title="Kembali ke Daftar PO"
          >
            <ArrowLeft size={15} />
            Kembali
          </button>
          <div>
            <h1 className="sf-title">Keranjang & Pemesanan Bahan Baku</h1>
            <p className="sf-subtitle">
              Pilih komoditas sayur dan buah dari supplier resmi, tentukan kuantitas, alamat tujuan, dan kirim pesanan.
            </p>
          </div>
        </div>
      </div>

      {/* Global Alerts */}
      {errorMessage && (
        <div
          className="sf-alert-card"
          style={{ borderColor: '#fecaca', backgroundColor: '#fef2f2', marginBottom: 16 }}
        >
          <AlertCircle size={18} color="#b91c1c" style={{ flexShrink: 0 }} />
          <div>
            <div style={{ fontWeight: 600, color: '#991b1b', fontSize: 13 }}>
              Gagal Memproses Pesanan
            </div>
            <div style={{ color: '#b91c1c', fontSize: 12.5, marginTop: 2 }}>{errorMessage}</div>
            {Object.keys(validationErrors).length > 0 && (
              <ul style={{ marginTop: 6, paddingLeft: 18, color: '#b91c1c', fontSize: 12 }}>
                {Object.entries(validationErrors).map(([field, msgs]) => (
                  <li key={field}>{msgs.join(', ')}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Stock warning advisory (non-blocking) */}
      {itemsExceedingStock.length > 0 && (
        <div
          className="sf-alert-card"
          style={{
            borderColor: '#fde68a',
            backgroundColor: '#fffbeb',
            marginBottom: 16,
            display: 'flex',
            alignItems: 'flex-start',
            gap: 10,
          }}
        >
          <AlertTriangle size={18} color="#d97706" style={{ flexShrink: 0, marginTop: 2 }} />
          <div style={{ fontSize: 12.5, color: '#92400e' }}>
            <strong>Peringatan Ketersediaan Stok Gudang:</strong> Terdapat{' '}
            <strong>{itemsExceedingStock.length} komoditas</strong> yang jumlah pesanannya melebihi
            stok aktual saat ini. Pesanan tetap dapat diajukan — Admin supplier akan meninjau dan
            memutuskan pemenuhan stok saat konfirmasi.
          </div>
        </div>
      )}

      {/* Main Form Layout (2 Columns: Catalog picker on left, Cart & Order details on right) */}
      <div className="sf-po-layout">
        {/* Left Column: Catalog Commodity Picker */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="sf-table-card" style={{ padding: 16 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 12,
              }}
            >
              <div
                style={{
                  fontWeight: 600,
                  fontSize: 13.5,
                  color: '#1e293b',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <Package size={16} color="#1a4f8a" />
                Pilih Komoditas Tambahan
              </div>
              {activeSupplierId && (
                <span className="sf-badge sf-badge--primary" style={{ fontSize: 11 }}>
                  Supplier: {activeSupplierName}
                </span>
              )}
            </div>

            {/* Search Input */}
            <div style={{ position: 'relative', marginBottom: 12, width: '100%' }}>
              <Search
                size={15}
                color="#94a3b8"
                style={{
                  position: 'absolute',
                  left: 12,
                  top: '50%',
                  transform: 'translateY(-50%)',
                }}
              />
              <input
                type="text"
                className="sf-form-input"
                style={{ paddingLeft: 36, width: '100%' }}
                placeholder="Cari nama komoditas atau SKU..."
                value={catalogQuery}
                onChange={(e) => setCatalogQuery(e.target.value)}
              />
            </div>

            {activeSupplierId && (
              <div
                style={{
                  padding: '6px 10px',
                  backgroundColor: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  borderRadius: 4,
                  fontSize: 11.5,
                  color: '#166534',
                  marginBottom: 12,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span>
                  Hanya menampilkan komoditas dari <strong>{activeSupplierName}</strong>.
                </span>
                <button
                  type="button"
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#b91c1c',
                    cursor: 'pointer',
                    fontSize: 11,
                    textDecoration: 'underline',
                  }}
                  onClick={handleClearCart}
                >
                  Kosongkan Keranjang
                </button>
              </div>
            )}

            {/* Catalog List */}
            <div className="sf-po-catalog-list">
              {isSearchingCatalog ? (
                <div style={{ textAlign: 'center', padding: 30, color: '#64748b', fontSize: 12.5 }}>
                  <div className="sf-loading-spinner" style={{ margin: '0 auto 8px' }} />
                  Memuat katalog...
                </div>
              ) : catalogResults.length > 0 ? (
                catalogResults.map((product) => {
                  const inCart = cartItems.some((i) => i.supplier_product_id === product.id);

                  return (
                    <CommodityCard
                      key={product.id}
                      product={product}
                      actionType="select"
                      onAction={(prod) => addItemToCart(prod, 1)}
                      inCart={inCart}
                      disabled={isSubmitting}
                    />
                  );
                })
              ) : (
                <div style={{ textAlign: 'center', padding: 30, color: '#94a3b8', fontSize: 12.5 }}>
                  Tidak ada komoditas yang cocok dengan pencarian.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Order Cart, Delivery Details, and Submission */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Order Details Card */}
          <div className="sf-table-card" style={{ padding: 16 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 14,
              }}
            >
              <div
                style={{
                  fontWeight: 600,
                  fontSize: 14,
                  color: '#1e293b',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <ShoppingCart size={16} color="#1a4f8a" />
                Keranjang Pesanan ({cartItems.length} Item)
              </div>
              {cartItems.length > 0 && (
                <button
                  type="button"
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#dc2626',
                    fontSize: 12,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                  }}
                  onClick={handleClearCart}
                  disabled={isSubmitting}
                >
                  <Trash2 size={13} />
                  Kosongkan
                </button>
              )}
            </div>

            {/* Cart Items Table */}
            {cartItems.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
                {cartItems.map((item) => {
                  const itemSubtotal = item.unit_price * item.ordered_quantity;
                  const isKg = item.unit?.toLowerCase().includes('kg');
                  const step = isKg ? 0.5 : 1;
                  const exceedsStock = item.ordered_quantity > item.available_stock;

                  return (
                    <div
                      key={item.supplier_product_id}
                      style={{
                        padding: 12,
                        backgroundColor: '#f8fafc',
                        border: exceedsStock ? '1px solid #fde68a' : '1px solid #e2e8f0',
                        borderRadius: 6,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          gap: 10,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                          <CommodityImage
                            src={item.image_url}
                            alt={item.product_name}
                            categorySlug={item.category_slug}
                            categoryName={item.category_name}
                            size={56}
                          />
                          <div style={{ minWidth: 0 }}>
                            <div
                              style={{
                                fontWeight: 600,
                                fontSize: 13,
                                color: '#1e293b',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {item.product_name}
                            </div>
                            <div style={{ fontSize: 11.5, color: '#64748b' }}>
                              {formatCurrency(item.unit_price)} / {item.unit} • Stok:{' '}
                              {formatQuantity(item.available_stock)} {item.unit}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          style={{
                            background: 'none',
                            border: 'none',
                            color: '#94a3b8',
                            cursor: 'pointer',
                            padding: 4,
                          }}
                          title="Hapus dari keranjang"
                          onClick={() => removeItem(item.supplier_product_id)}
                          disabled={isSubmitting}
                        >
                          <Trash2 size={15} color="#ef4444" />
                        </button>
                      </div>

                      {/* Non-blocking stock warning badge */}
                      {exceedsStock && (
                        <div
                          style={{
                            padding: '4px 8px',
                            backgroundColor: '#fffbeb',
                            borderRadius: 4,
                            fontSize: 11,
                            color: '#b45309',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 5,
                          }}
                        >
                          <AlertTriangle size={12} color="#d97706" />
                          <span>
                            Pesanan ({formatQuantity(item.ordered_quantity)} {item.unit}) melebihi
                            stok gudang ({formatQuantity(item.available_stock)} {item.unit}).
                          </span>
                        </div>
                      )}

                      {/* Quantity Stepper & Subtotal Row */}
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: 10,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <button
                            type="button"
                            className="sf-btn sf-btn--secondary sf-btn--sm"
                            style={{ padding: '3px 8px', minWidth: 28 }}
                            onClick={() =>
                              updateQuantity(
                                item.supplier_product_id,
                                Math.max(step, item.ordered_quantity - step)
                              )
                            }
                            disabled={isSubmitting || item.ordered_quantity <= step}
                          >
                            <Minus size={12} />
                          </button>
                          <input
                            type="number"
                            className="sf-form-input"
                            style={{
                              width: 78,
                              textAlign: 'center',
                              padding: '4px 6px',
                              height: 30,
                            }}
                            value={item.ordered_quantity}
                            min={isKg ? 0.1 : 1}
                            step={step}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value);
                              if (!isNaN(val) && val > 0) {
                                updateQuantity(item.supplier_product_id, val);
                              }
                            }}
                            disabled={isSubmitting}
                          />
                          <span style={{ fontSize: 12, color: '#64748b' }}>{item.unit}</span>
                          <button
                            type="button"
                            className="sf-btn sf-btn--secondary sf-btn--sm"
                            style={{ padding: '3px 8px', minWidth: 28 }}
                            onClick={() =>
                              updateQuantity(item.supplier_product_id, item.ordered_quantity + step)
                            }
                            disabled={isSubmitting}
                          >
                            <Plus size={12} />
                          </button>
                        </div>

                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: 11, color: '#64748b' }}>Subtotal</div>
                          <div style={{ fontWeight: 700, color: '#1a4f8a', fontSize: 13.5 }}>
                            {formatCurrency(itemSubtotal)}
                          </div>
                        </div>
                      </div>

                      {/* Item notes (optional) */}
                      <div>
                        <input
                          type="text"
                          className="sf-form-input"
                          style={{ fontSize: 11.5, padding: '4px 8px', height: 28 }}
                          placeholder="Catatan kemasan/spesifikasi item ini (opsional)..."
                          value={item.item_notes || ''}
                          onChange={(e) =>
                            updateItemNotes(item.supplier_product_id, e.target.value)
                          }
                          disabled={isSubmitting}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div
                style={{
                  textAlign: 'center',
                  padding: '36px 16px',
                  backgroundColor: '#f8fafc',
                  border: '1px dashed #cbd5e1',
                  borderRadius: 6,
                  marginBottom: 16,
                  color: '#64748b',
                }}
              >
                <ShoppingCart size={28} color="#94a3b8" style={{ margin: '0 auto 8px' }} />
                <div style={{ fontWeight: 600, fontSize: 13, color: '#334155' }}>
                  Keranjang Masih Kosong
                </div>
                <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>
                  Pilih produk dari katalog di sebelah kiri untuk menambahkan ke pesanan pembelian.
                </div>
              </div>
            )}

            {/* Delivery & Schedule Fields */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                borderTop: '1px solid #e2e8f0',
                paddingTop: 14,
              }}
            >
              <div className="sf-form-group">
                <label
                  className="sf-form-label sf-form-label-required"
                  style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                >
                  <Calendar size={14} color="#64748b" />
                  Tanggal Pengiriman yang Diharapkan:
                </label>
                <input
                  type="date"
                  className="sf-form-input"
                  min={getMinDeliveryDate()}
                  value={expectedDeliveryDate}
                  onChange={(e) => setExpectedDeliveryDate(e.target.value)}
                  disabled={isSubmitting}
                  required
                />
                <div className="sf-form-help">
                  Pilih tanggal pengiriman yang diharapkan tiba di restoran.
                </div>
              </div>

              {/* Delivery Address Field */}
              <div className="sf-form-group">
                <label
                  className="sf-form-label sf-form-label-required"
                  style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                >
                  <MapPin size={14} color="#64748b" />
                  Alamat Pengiriman Restoran:
                </label>
                <textarea
                  className="sf-form-textarea"
                  rows={2}
                  placeholder="Masukkan alamat lengkap tujuan pengiriman pesanan..."
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  disabled={isSubmitting}
                  required
                />
                <div className="sf-form-help">
                  Alamat tujuan otomatis terisi dari profil restoran dan dapat disesuaikan bila perlu.
                </div>
              </div>

              <div className="sf-form-group">
                <label
                  className="sf-form-label"
                  style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                >
                  <MapPin size={14} color="#64748b" />
                  Instruksi / Catatan Pengiriman Tambahan (Opsional):
                </label>
                <textarea
                  className="sf-form-textarea"
                  rows={2}
                  placeholder="Contoh: Loading dock dapur restoran lantai basement. Mohon tiba sebelum jam 09:00 WIB untuk persiapan lunch service."
                  value={deliveryNotes}
                  onChange={(e) => setDeliveryNotes(e.target.value)}
                  disabled={isSubmitting}
                />
              </div>
            </div>

            {/* Cost Summary Box */}
            <div style={{ marginTop: 16 }} className="sf-calc-box">
              <div className="sf-calc-row">
                <span className="sf-calc-label">Total Item</span>
                <span className="sf-calc-val">{cartItems.length} Komoditas</span>
              </div>
              <div className="sf-calc-row">
                <span className="sf-calc-label">Subtotal Produk</span>
                <span className="sf-calc-val">{formatCurrency(subtotalAmount)}</span>
              </div>
              <div
                className="sf-calc-row"
                style={{
                  borderTop: '1px solid #cbd5e1',
                  paddingTop: 8,
                  marginTop: 4,
                  fontSize: 14,
                }}
              >
                <span style={{ fontWeight: 700, color: '#0f172a' }}>Estimasi Total</span>
                <span style={{ fontWeight: 700, color: '#1a4f8a', fontSize: 16 }}>
                  {formatCurrency(totalAmount)}
                </span>
              </div>
            </div>

            {/* Action Buttons */}
            <div
              style={{
                display: 'flex',
                gap: 10,
                marginTop: 18,
                justifyContent: 'flex-end',
                flexWrap: 'wrap',
              }}
            >
              <button
                type="button"
                className="sf-btn sf-btn--secondary"
                onClick={onBack}
                disabled={isSubmitting}
              >
                Batal
              </button>
              <button
                type="button"
                className="sf-btn sf-btn-primary"
                onClick={() => handleCreateOrder('SUBMITTED')}
                disabled={isSubmitting || cartItems.length === 0}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '11px 22px',
                  fontSize: 14,
                  fontWeight: 600,
                }}
              >
                {isSubmitting ? (
                  <>
                    <span className="sf-btn-spinner" />
                    Memproses...
                  </>
                ) : (
                  <>
                    <Send size={15} />
                    Kirim Pesanan
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

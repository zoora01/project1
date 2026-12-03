import { useState } from 'react';
import { Eye, Minus, Plus, ShoppingCart } from 'lucide-react';
import CommodityImage from './CommodityImage';
import { formatCurrency, formatQuantity, getStockStatusInfo } from '../../lib/formatters';
import type { SupplierProduct } from '../../types/product';

interface Props {
  product: SupplierProduct;
  actionType?: 'select' | 'order'; // 'select' for PO picker, 'order' for catalog page
  onAction?: (product: SupplierProduct, quantity?: number) => void;
  onDetail?: (product: SupplierProduct) => void;
  inCart?: boolean;
  disabled?: boolean;
  isRestaurant?: boolean;
}

export default function CommodityCard({
  product,
  actionType = 'select',
  onAction,
  onDetail,
  inCart = false,
  disabled = false,
  isRestaurant = false,
}: Props) {
  const stockInfo = getStockStatusInfo(product.stock_status);
  const isOutOfStock = product.available_stock <= 0;
  const productName = product.name || (product as any).product_name || 'Komoditas';
  const unitPrice = product.unit_price ?? (product as any).price ?? 0;

  const isKg = product.unit?.toLowerCase().includes('kg');
  const stepVal = isKg ? 0.5 : 1;
  const minVal = isKg ? 0.5 : 1;
  const [orderQty, setOrderQty] = useState<number>(1);

  const handleQtyChange = (val: string) => {
    const num = parseFloat(val);
    if (!isNaN(num) && num > 0) {
      setOrderQty(Math.round(num * 100) / 100);
    } else if (val === '') {
      setOrderQty(minVal);
    }
  };

  const adjustQty = (delta: number) => {
    setOrderQty((prev) => {
      const next = Math.round((prev + delta) * 100) / 100;
      return next < minVal ? minVal : next;
    });
  };

  return (
    <div
      className={`sf-commodity-card ${inCart ? 'sf-commodity-card--incart' : ''}`}
      role="article"
      aria-label={`${productName} - ${product.sku}`}
    >
      {/* ── Kiri: Gambar Produk (112x112px) ─────────────────────────────────── */}
      <div className="sf-commodity-card-image-col">
        <CommodityImage
          src={product.image_url}
          alt={productName}
          categorySlug={product.category_slug}
          categoryName={product.category_name}
          size={112}
        />
      </div>

      {/* ── Tengah: Informasi Komoditas ────────────────────────────────────── */}
      <div className="sf-commodity-card-info-col">
        <div className="sf-commodity-card-name-row">
          <h4 className="sf-commodity-card-title">{productName}</h4>
          <span className="sf-table-sku">{product.sku}</span>
        </div>

        <div className="sf-commodity-card-meta-row">
          <span className="sf-commodity-card-supplier">
            {product.supplier_name || 'PT Wiragati Utama'}
          </span>
          {product.category_name && (
            <>
              <span className="sf-commodity-card-meta-sep">•</span>
              <span className="sf-commodity-card-cat-badge">{product.category_name}</span>
            </>
          )}
        </div>

        {product.description && (
          <p className="sf-commodity-card-desc">{product.description}</p>
        )}
      </div>

      {/* ── Kanan: Harga, Satuan, Stok, dan Aksi ───────────────────────────── */}
      <div className="sf-commodity-card-action-col">
        <div className="sf-commodity-card-pricing">
          <div className="sf-commodity-card-price">
            {formatCurrency(unitPrice)}{' '}
            <span className="sf-commodity-card-unit">/ {product.unit}</span>
          </div>
          <span
            className={`sf-badge sf-badge--${stockInfo.variant} sf-commodity-card-stock-badge`}
          >
            Stok: {formatQuantity(product.available_stock)} {product.stock_unit || product.unit}
          </span>
        </div>

        <div className="sf-commodity-card-buttons">
          {actionType === 'select' ? (
            <button
              type="button"
              className={`sf-btn sf-btn-primary sf-btn--sm sf-commodity-card-btn ${
                inCart ? 'sf-btn--incart' : ''
              }`}
              onClick={() => onAction?.(product)}
              disabled={isOutOfStock || disabled}
              title={
                isOutOfStock
                  ? 'Stok produk habis'
                  : inCart
                  ? 'Tambah kuantitas di keranjang (+1)'
                  : 'Pilih komoditas ini'
              }
            >
              <Plus size={14} />
              <span>{isOutOfStock ? 'Habis' : inCart ? 'Tambah' : 'Pilih'}</span>
            </button>
          ) : (
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              {isRestaurant && onAction && (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      border: '1px solid var(--sf-border)',
                      borderRadius: 'var(--sf-radius)',
                      overflow: 'hidden',
                      backgroundColor: '#fff',
                      height: 30,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => adjustQty(-stepVal)}
                      disabled={isOutOfStock || disabled || orderQty <= minVal}
                      style={{
                        border: 'none',
                        background: '#f8fafc',
                        padding: '0 7px',
                        height: '100%',
                        cursor: isOutOfStock || disabled || orderQty <= minVal ? 'not-allowed' : 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        color: '#334155',
                      }}
                      title={`Kurangi ${stepVal} ${product.unit}`}
                    >
                      <Minus size={12} />
                    </button>
                    <input
                      type="number"
                      min={minVal}
                      step={stepVal}
                      value={orderQty}
                      onChange={(e) => handleQtyChange(e.target.value)}
                      disabled={isOutOfStock || disabled}
                      style={{
                        width: 46,
                        padding: '2px 4px',
                        fontSize: 12,
                        textAlign: 'center',
                        height: '100%',
                        border: 'none',
                        borderLeft: '1px solid var(--sf-border)',
                        borderRight: '1px solid var(--sf-border)',
                        outline: 'none',
                      }}
                      title={`Kuantitas (${product.unit})`}
                    />
                    <button
                      type="button"
                      onClick={() => adjustQty(stepVal)}
                      disabled={isOutOfStock || disabled}
                      style={{
                        border: 'none',
                        background: '#f8fafc',
                        padding: '0 7px',
                        height: '100%',
                        cursor: isOutOfStock || disabled ? 'not-allowed' : 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        color: '#334155',
                      }}
                      title={`Tambah ${stepVal} ${product.unit}`}
                    >
                      <Plus size={12} />
                    </button>
                  </div>
                  <button
                    type="button"
                    className={`sf-btn sf-btn-primary sf-btn--sm ${inCart ? 'sf-btn--incart' : ''}`}
                    onClick={() => onAction(product, orderQty)}
                    disabled={isOutOfStock || disabled}
                    title={isOutOfStock ? 'Stok produk habis' : 'Tambah ke Keranjang'}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4, height: 30 }}
                  >
                    <ShoppingCart size={13} />
                    <span>{isOutOfStock ? 'Habis' : inCart ? '+ Keranjang' : 'Pesan'}</span>
                  </button>
                </div>
              )}

              {onDetail && (
                <button
                  type="button"
                  className="sf-btn sf-btn--secondary sf-btn--sm"
                  onClick={() => onDetail(product)}
                  title="Lihat spesifikasi lengkap"
                  style={{ height: 30 }}
                >
                  <Eye size={13} />
                  <span>Detail</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

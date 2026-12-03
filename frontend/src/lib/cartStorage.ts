import type { CartItem } from '../types/order';
import type { SupplierProduct } from '../types/product';

const CART_PREFIX = 'supplyflow_cart_';

function getStorageKey(userId?: number | string): string {
  return `${CART_PREFIX}${userId ?? 'default'}`;
}

export function getCart(userId?: number | string): CartItem[] {
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCart(items: CartItem[], userId?: number | string): void {
  try {
    localStorage.setItem(getStorageKey(userId), JSON.stringify(items));
    window.dispatchEvent(new CustomEvent('sf-cart-updated', { detail: { items } }));
  } catch {
    // Ignore storage quota errors
  }
}

export function addToCart(
  product: SupplierProduct,
  quantity = 1,
  userId?: number | string
): { success: boolean; message?: string; cart: CartItem[] } {
  const current = getCart(userId);
  const productName = product.name || (product as any).product_name || 'Komoditas';
  const unitPrice = product.unit_price ?? (product as any).price ?? 0;

  // Single-supplier check
  if (current.length > 0 && current[0].supplier_id !== product.supplier_id) {
    const existingSupplier = current[0].supplier_name || 'supplier sebelumnya';
    return {
      success: false,
      message: `Satu Purchase Order hanya boleh berisi produk dari satu supplier (${existingSupplier}). Selesaikan atau kosongkan keranjang terlebih dahulu.`,
      cart: current,
    };
  }

  const existingIndex = current.findIndex((i) => i.supplier_product_id === product.id);
  let updated: CartItem[];

  if (existingIndex >= 0) {
    const nextQty = Math.round((current[existingIndex].ordered_quantity + quantity) * 100) / 100;
    updated = current.map((item, idx) =>
      idx === existingIndex ? { ...item, ordered_quantity: nextQty } : item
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
      ordered_quantity: quantity > 0 ? quantity : 1,
      available_stock: product.available_stock,
      supplier_id: product.supplier_id,
      supplier_name: product.supplier_name,
    };
    updated = [...current, newItem];
  }

  saveCart(updated, userId);
  return { success: true, cart: updated };
}

export function updateCartQuantity(
  supplierProductId: number,
  quantity: number,
  userId?: number | string
): CartItem[] {
  const current = getCart(userId);
  if (quantity <= 0) {
    return removeFromCart(supplierProductId, userId);
  }

  const updated = current.map((item) =>
    item.supplier_product_id === supplierProductId
      ? { ...item, ordered_quantity: Math.round(quantity * 100) / 100 }
      : item
  );
  saveCart(updated, userId);
  return updated;
}

export function updateCartNotes(
  supplierProductId: number,
  notes: string,
  userId?: number | string
): CartItem[] {
  const current = getCart(userId);
  const updated = current.map((item) =>
    item.supplier_product_id === supplierProductId
      ? { ...item, item_notes: notes }
      : item
  );
  saveCart(updated, userId);
  return updated;
}

export function removeFromCart(supplierProductId: number, userId?: number | string): CartItem[] {
  const current = getCart(userId);
  const updated = current.filter((item) => item.supplier_product_id !== supplierProductId);
  saveCart(updated, userId);
  return updated;
}

export function clearCart(userId?: number | string): void {
  try {
    localStorage.removeItem(getStorageKey(userId));
    window.dispatchEvent(new CustomEvent('sf-cart-updated', { detail: { items: [] } }));
  } catch {
    // Ignore
  }
}

export function replaceCartFromReorder(items: CartItem[], userId?: number | string): void {
  saveCart(items, userId);
}

export function getCartTotals(items: CartItem[]): { totalItems: number; subtotal: number } {
  const totalItems = items.reduce((sum, i) => sum + i.ordered_quantity, 0);
  const subtotal = items.reduce((sum, i) => sum + i.unit_price * i.ordered_quantity, 0);
  return { totalItems, subtotal };
}


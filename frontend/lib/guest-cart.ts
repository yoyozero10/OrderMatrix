import { cartApi } from "@/lib/api/services";
import type { Cart, CartItem } from "@/lib/api/types";

const GUEST_CART_KEY = "om_guest_cart";
export const CART_UPDATED_EVENT = "om-cart-updated";

export interface GuestCartItem {
  id: string; // deterministic guest item id = `guest-${variantId}`
  variantId: string;
  productId: string;
  productName: string;
  sku: string;
  price: number;
  stock: number;
  quantity: number;
  imageUrl?: string | null;
  optionValues?: { optionType: string; value: string }[];
}

export function notifyCartUpdated() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(CART_UPDATED_EVENT));
  }
}

export function getGuestCartItems(): GuestCartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(GUEST_CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveGuestCartItems(items: GuestCartItem[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(GUEST_CART_KEY, JSON.stringify(items));
    notifyCartUpdated();
  } catch {
    // Ignore quota errors
  }
}

export function getGuestCartCount(): number {
  return getGuestCartItems().reduce((sum, item) => sum + (item.quantity || 1), 0);
}

export function addToGuestCart(
  item: Omit<GuestCartItem, "id">
): GuestCartItem[] {
  const current = getGuestCartItems();
  const existingIdx = current.findIndex((x) => x.variantId === item.variantId);

  if (existingIdx >= 0) {
    const existing = current[existingIdx];
    const nextQty = Math.min(
      Math.max(1, existing.stock || item.stock || 99),
      existing.quantity + item.quantity
    );
    current[existingIdx] = {
      ...existing,
      ...item,
      id: existing.id,
      quantity: nextQty
    };
  } else {
    current.push({
      ...item,
      id: `guest-${item.variantId}`
    });
  }

  saveGuestCartItems(current);
  return current;
}

export function updateGuestCartItem(itemId: string, quantity: number): GuestCartItem[] {
  const current = getGuestCartItems();
  const next = current
    .map((item) => {
      if (item.id !== itemId) return item;
      const clamped = Math.min(Math.max(1, item.stock || 99), Math.max(1, quantity));
      return { ...item, quantity: clamped };
    })
    .filter((item) => item.quantity > 0);

  saveGuestCartItems(next);
  return next;
}

export function removeGuestCartItem(itemId: string): GuestCartItem[] {
  const next = getGuestCartItems().filter((item) => item.id !== itemId);
  saveGuestCartItems(next);
  return next;
}

export function guestItemsToCart(items: GuestCartItem[]): Cart {
  const mapped: CartItem[] = items.map((item) => ({
    id: item.id,
    quantity: item.quantity,
    subtotal: Number(item.price) * item.quantity,
    variant: {
      id: item.variantId,
      sku: item.sku,
      price: Number(item.price),
      stock: item.stock,
      status: "active",
      imageUrl: item.imageUrl ?? null,
      optionValues: item.optionValues ?? [],
      product: {
        id: item.productId,
        name: item.productName,
        primaryImage: item.imageUrl ?? null
      }
    }
  }));

  return {
    id: "guest-cart",
    items: mapped,
    totalItems: mapped.reduce((sum, i) => sum + i.quantity, 0),
    totalAmount: mapped.reduce((sum, i) => sum + i.subtotal, 0),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}

/**
 * Tự động gộp toàn bộ sản phẩm từ Guest Cart (localStorage) vào giỏ hàng DB ngay khi user đăng nhập
 */
export async function mergeGuestCartToServer(accessToken: string): Promise<Record<string, string>> {
  const merge = async () => {
    const merged: Record<string, string> = Object.create(null);
    for (const item of getGuestCartItems()) {
      try {
        const cart = await cartApi.addItem(accessToken, {
          variantId: item.variantId,
          quantity: item.quantity
        });
        const added = cart.items.find((row) => row.variant?.id === item.variantId);
        if (added) merged[item.variantId] = added.id;
        // Keep quantities added in another tab while the request was in flight.
        saveGuestCartItems(getGuestCartItems().flatMap((row) => {
          if (row.id !== item.id) return [row];
          const remaining = row.quantity - item.quantity;
          return remaining > 0 ? [{ ...row, quantity: remaining }] : [];
        }));
      } catch {
        // Retain rejected rows so the shopper can adjust or retry them.
      }
    }
    return merged;
  };
  return navigator.locks ? navigator.locks.request(GUEST_CART_KEY, merge) : merge();
}

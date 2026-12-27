export const CART_SELECTION_KEY = "om_checkout_cart_item_ids";
export const BUY_NOW_KEY = "om_buy_now_item";
const GUEST_SELECTION_KEY = "om_guest_checkout";
const INTENT_LIFETIME = 30 * 60 * 1000;

export type BuyNowSnapshot = {
  productId: string;
  productName: string;
  variantId: string;
  sku: string;
  price: number;
  quantity: number;
  optionValues?: { optionType: string; value: string }[];
};

export function saveGuestSelection(variantIds: string[]) {
  sessionStorage.setItem(GUEST_SELECTION_KEY, JSON.stringify({ variantIds, createdAt: Date.now() }));
}

export function resumeGuestSelection(merged: Record<string, string>) {
  try {
    const raw = sessionStorage.getItem(GUEST_SELECTION_KEY);
    sessionStorage.removeItem(GUEST_SELECTION_KEY);
    if (!raw) return true;
    const { variantIds, createdAt } = JSON.parse(raw) as { variantIds: string[]; createdAt: number };
    if (!Array.isArray(variantIds) || !(Date.now() - createdAt < INTENT_LIFETIME)) return false;
    const cartIds = variantIds.map((id) => merged[id]);
    if (!cartIds.length || !cartIds.every(Boolean)) return false;
    sessionStorage.setItem(CART_SELECTION_KEY, JSON.stringify(cartIds));
    return true;
  } catch {
    return false;
  }
}

export function saveBuyNow(item: BuyNowSnapshot) {
  sessionStorage.setItem(BUY_NOW_KEY, JSON.stringify({ item, createdAt: Date.now() }));
  sessionStorage.removeItem(CART_SELECTION_KEY);
}

export function readBuyNow(): BuyNowSnapshot | null {
  const raw = sessionStorage.getItem(BUY_NOW_KEY);
  if (!raw) return null;
  const { item, createdAt } = JSON.parse(raw) as { item?: BuyNowSnapshot; createdAt?: number };
  if (item?.variantId && item.quantity > 0 && typeof createdAt === "number" &&
    Date.now() - createdAt < INTENT_LIFETIME) return item;
  sessionStorage.removeItem(BUY_NOW_KEY);
  return null;
}

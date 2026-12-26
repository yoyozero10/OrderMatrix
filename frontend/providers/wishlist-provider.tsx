"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from "react";
import { useRouter } from "next/navigation";
import { wishlistApi } from "@/lib/api/services";
import { useAuth } from "@/providers/auth-provider";

type WishlistContextValue = {
  wishlistedIds: string[];
  count: number;
  isWishlisted: (productId: string) => boolean;
  toggleWishlist: (productId: string) => Promise<void>;
  refreshWishlist: () => Promise<void>;
};

const WishlistContext = createContext<WishlistContextValue | undefined>(undefined);

export function WishlistProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const router = useRouter();
  const [wishlistedIds, setWishlistedIds] = useState<string[]>([]);

  const refreshWishlist = useCallback(async () => {
    if (!auth.isAuthenticated || !auth.accessToken) {
      setWishlistedIds([]);
      return;
    }
    try {
      const res = await wishlistApi.getIds(auth.accessToken);
      setWishlistedIds(res.productIds ?? []);
    } catch {
      // Ignore silent load errors
    }
  }, [auth.accessToken, auth.isAuthenticated]);

  useEffect(() => {
    void refreshWishlist();
  }, [refreshWishlist]);

  const isWishlisted = useCallback(
    (productId: string) => wishlistedIds.includes(productId),
    [wishlistedIds]
  );

  const toggleWishlist = useCallback(
    async (productId: string) => {
      if (!auth.isAuthenticated || !auth.accessToken) {
        router.push("/login");
        return;
      }

      const wasSaved = wishlistedIds.includes(productId);
      // Optimistic update
      setWishlistedIds((prev) =>
        wasSaved ? prev.filter((id) => id !== productId) : [productId, ...prev]
      );

      try {
        const res = await wishlistApi.toggle(auth.accessToken, productId);
        setWishlistedIds((prev) =>
          res.wishlisted
            ? prev.includes(productId)
              ? prev
              : [productId, ...prev]
            : prev.filter((id) => id !== productId)
        );
      } catch {
        // Revert on failure
        setWishlistedIds((prev) =>
          wasSaved
            ? prev.includes(productId)
              ? prev
              : [productId, ...prev]
            : prev.filter((id) => id !== productId)
        );
      }
    },
    [auth.accessToken, auth.isAuthenticated, router, wishlistedIds]
  );

  const value = useMemo<WishlistContextValue>(
    () => ({
      wishlistedIds,
      count: wishlistedIds.length,
      isWishlisted,
      toggleWishlist,
      refreshWishlist
    }),
    [isWishlisted, refreshWishlist, toggleWishlist, wishlistedIds]
  );

  return (
    <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>
  );
}

export function useWishlist() {
  const ctx = useContext(WishlistContext);
  if (!ctx) {
    throw new Error("useWishlist must be used inside WishlistProvider");
  }
  return ctx;
}

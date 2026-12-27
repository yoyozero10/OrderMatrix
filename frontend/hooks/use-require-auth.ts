"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/providers/auth-provider";
import { loginHref } from "@/lib/auth-navigation";

type Options = {
  adminOnly?: boolean;
  redirectTo?: string;
};

export function useRequireAuth(options: Options = {}) {
  const { adminOnly = false, redirectTo } = options;
  const pathname = usePathname();
  const router = useRouter();
  const auth = useAuth();

  useEffect(() => {
    if (!auth.isReady) {
      return;
    }

    if (!auth.isAuthenticated) {
      router.replace(redirectTo ?? loginHref(pathname));
      return;
    }

    if (adminOnly && !auth.isAdmin) {
      router.replace("/");
    }
  }, [adminOnly, auth.isAdmin, auth.isAuthenticated, auth.isReady, pathname, redirectTo, router]);

  return auth;
}

"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Brand } from "@/components/layout/brand";
import { Icon } from "@/components/ui/icon";
import { useAuth } from "@/providers/auth-provider";
import { useTheme } from "@/providers/theme-provider";
import { useWishlist } from "@/providers/wishlist-provider";
import { cartApi } from "@/lib/api/services";
import { CART_UPDATED_EVENT, getGuestCartCount } from "@/lib/guest-cart";

export function MainHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { isReady, isAuthenticated, accessToken, isAdmin, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { count: wishlistCount } = useWishlist();
  const [cartCount, setCartCount] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!isReady) return;
    let requestId = 0;

    const syncCartCount = async () => {
      const id = ++requestId;
      try {
        const count = isAuthenticated && accessToken
          ? (await cartApi.getCart(accessToken)).items?.reduce((sum, item) => sum + item.quantity, 0) ?? 0
          : getGuestCartCount();
        if (id === requestId) setCartCount(count);
      } catch {
        if (id === requestId) setCartCount(0);
      }
    };

    void syncCartCount();
    window.addEventListener(CART_UPDATED_EVENT, syncCartCount);
    window.addEventListener("storage", syncCartCount);
    return () => {
      requestId++;
      window.removeEventListener(CART_UPDATED_EVENT, syncCartCount);
      window.removeEventListener("storage", syncCartCount);
    };
  }, [isReady, isAuthenticated, accessToken, pathname]);

  const nav = [
    { href: "/", label: "Sản phẩm", active: pathname === "/" || pathname.startsWith("/products/") },
    { href: "/orders", label: "Đơn hàng", active: pathname.startsWith("/orders") },
    ...(isAdmin ? [{ href: "/admin", label: "Quản trị", active: pathname.startsWith("/admin") }] : [])
  ];

  return (
    <header className="site-header" onKeyDown={(event) => {
      if (event.key === "Escape" && menuOpen) {
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    }}>
      <div className="site-width header-inner">
        <Brand />
        <nav className="header-nav" aria-label="Điều hướng chính">
          {nav.map(({ href, label, active }) => (
            <Link key={href} href={href} aria-current={active ? "page" : undefined}>{label}</Link>
          ))}
        </nav>

        <div className="header-actions">
          <button
            type="button"
            className="header-icon"
            onClick={toggleTheme}
            aria-label={isDark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
            title={isDark ? "Giao diện sáng" : "Giao diện tối"}
          >
            <Icon name={isDark ? "sun" : "moon"} width="19" height="19" />
          </button>
          <Link href="/wishlist" className="header-icon" aria-label={`Yêu thích (${wishlistCount})`}
            aria-current={pathname === "/wishlist" ? "page" : undefined}>
            <Icon name="heart" />
            {wishlistCount > 0 && <span className="wishlist-dot" />}
          </Link>
          <Link href="/cart" className="header-icon header-bag" aria-label={`Túi hàng (${cartCount})`}
            aria-current={pathname === "/cart" ? "page" : undefined}>
            <Icon name="bag" />
            <span className="hidden xl:inline">Túi hàng</span>
            {cartCount > 0 && <span className="header-count">{cartCount}</span>}
          </Link>
          <Link href={isAuthenticated ? "/profile" : "/login"} className="header-icon header-account"
            aria-label={isAuthenticated ? "Tài khoản" : "Đăng nhập"}
            aria-current={pathname === (isAuthenticated ? "/profile" : "/login") ? "page" : undefined}>
            <Icon name="user" />
            <span className="hidden xl:inline">{isAuthenticated ? "Tài khoản" : "Đăng nhập"}</span>
          </Link>
          {isAuthenticated && (
            <button type="button" className="header-logout"
              onClick={async () => {
                await logout();
                router.push("/login");
              }}>
              Đăng xuất
            </button>
          )}
          <button type="button" className="header-icon header-menu-button" ref={menuButton}
            aria-label={menuOpen ? "Đóng menu" : "Mở menu"} aria-expanded={menuOpen}
            aria-controls="mobile-navigation" onClick={() => setMenuOpen(!menuOpen)}>
            <Icon name={menuOpen ? "close" : "menu"} />
          </button>
        </div>
      </div>

      <nav id="mobile-navigation" aria-label="Điều hướng trên điện thoại"
        className="site-width mobile-navigation" hidden={!menuOpen}>
        {nav.map(({ href, label, active }) => (
          <Link key={href} href={href} aria-current={active ? "page" : undefined} onClick={() => setMenuOpen(false)}>
            {label}<Icon name="arrow" width="16" height="16" />
          </Link>
        ))}
        {isAuthenticated && (
          <button type="button" onClick={async () => {
            setMenuOpen(false);
            await logout();
            router.push("/login");
          }}>
            Đăng xuất
          </button>
        )}
      </nav>
    </header>
  );
}

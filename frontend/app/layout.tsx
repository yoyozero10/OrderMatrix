import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import "@/app/globals.css";
import { AppProviders } from "@/providers/app-providers";
import { MainHeader } from "@/components/layout/main-header";
import { Brand } from "@/components/layout/brand";
import { SiteBackground } from "@/components/layout/site-background";

export const metadata: Metadata = {
  title: {
    default: "OrderMatrix | Hệ sinh thái Apple & Quản lý biến thể SKU",
    template: "%s | OrderMatrix"
  },
  description:
    "Khám phá thiết bị Apple, chọn màu sắc và cấu hình phù hợp, lưu sản phẩm yêu thích và theo dõi đơn hàng tại OrderMatrix.",
  keywords: [
    "OrderMatrix",
    "Apple Store",
    "iPhone 16 Pro Max",
    "MacBook Pro M3 Max",
    "iPad Pro M4",
    "E-Commerce SKU Matrix"
  ],
  openGraph: {
    type: "website",
    locale: "vi_VN",
    siteName: "OrderMatrix",
    title: "OrderMatrix | Hệ sinh thái Apple & Quản lý biến thể SKU",
    description:
      "Mua sắm iPhone, MacBook, iPad, Apple Watch chính hãng với cấu hình SKU đa chiều, tồn kho thời gian thực và giao hàng hỏa tốc."
  },
  robots: {
    index: true,
    follow: true
  }
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('om_theme');var m=t==='light'?'light':'dark';var r=document.documentElement;r.classList.toggle('dark',m==='dark');r.dataset.theme=m;}catch(e){}})();`;

export default function RootLayout({
  children
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="vi" className="dark" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <AppProviders>
          <SiteBackground />
          <a href="#main-content" className="skip-link">Chuyển đến nội dung</a>
          <div className="site-shell">
            <MainHeader />
            <main id="main-content" className="site-width site-main" tabIndex={-1}>
              {children}
            </main>
            <footer className="site-footer">
              <div className="site-width footer-inner">
                <Brand />
                <nav aria-label="Liên kết cuối trang">
                  <Link href="/">Sản phẩm</Link>
                  <Link href="/orders">Đơn hàng</Link>
                  <Link href="/profile">Tài khoản</Link>
                </nav>
              </div>
            </footer>
          </div>
        </AppProviders>
      </body>
    </html>
  );
}

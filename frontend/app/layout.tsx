import type { Metadata } from "next";
import type { ReactNode } from "react";
import { DM_Sans, Space_Grotesk } from "next/font/google";
import "@/app/globals.css";
import { AppProviders } from "@/providers/app-providers";
import { MainHeader } from "@/components/layout/main-header";

const bodyFont = DM_Sans({
  subsets: ["latin"],
  variable: "--font-body"
});

const headingFont = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-heading"
});

export const metadata: Metadata = {
  title: {
    default: "OrderMatrix | Hệ sinh thái Apple & Quản lý biến thể SKU",
    template: "%s | OrderMatrix"
  },
  description:
    "Nền tảng thương mại điện tử hiệu năng cao với ma trận biến thể SKU đa chiều, kiểm soát tồn kho giao dịch nguyên tử và trải nghiệm Apple Liquid Glass.",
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

export default function RootLayout({
  children
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="vi">
      <body className={`${bodyFont.variable} ${headingFont.variable}`}>
        <AppProviders>
          <div className="min-h-screen">
            <MainHeader />
            <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
              {children}
            </main>
          </div>
        </AppProviders>
      </body>
    </html>
  );
}

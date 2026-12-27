"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "@/components/ui/icon";

const adminNav: { href: string; label: string; icon: IconName }[] = [
  { href: "/admin", label: "Tổng quan", icon: "grid" },
  { href: "/admin/products", label: "Sản phẩm & SKU", icon: "phone" },
  { href: "/admin/options", label: "Thuộc tính", icon: "filters" },
  { href: "/admin/inventory", label: "Kho hàng", icon: "package" },
  { href: "/admin/orders", label: "Đơn hàng", icon: "list" },
  { href: "/admin/coupons", label: "Mã giảm giá", icon: "ticket" },
  { href: "/admin/categories", label: "Danh mục", icon: "grid" },
  { href: "/admin/users", label: "Người dùng", icon: "user" }
];

export function AdminSidebar() {
  const pathname = usePathname();

  return (
    <aside className="admin-sidebar">
      <p className="mb-2 hidden border-b border-mist px-2 pb-3 pt-1 font-heading text-lg lg:block">Quản trị</p>
      <nav className="admin-nav space-y-0 lg:space-y-1" aria-label="Điều hướng quản trị">
        {adminNav.map(({ href, label, icon }) => (
          <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}>
            <Icon name={icon} width="17" height="17" /> {label}
          </Link>
        ))}
      </nav>
    </aside>
  );
}

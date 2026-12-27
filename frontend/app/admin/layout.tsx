"use client";

import { AdminSidebar } from "@/components/layout/admin-sidebar";
import { Card } from "@/components/ui/card";
import { useRequireAuth } from "@/hooks/use-require-auth";
import type { ReactNode } from "react";

export default function AdminLayout({ children }: { children: ReactNode }) {
  const auth = useRequireAuth({ adminOnly: true });

  if (!auth.isReady) {
    return <Card role="status" className="py-14 text-center text-sm text-slate">Đang tải khu vực quản trị…</Card>;
  }

  if (!auth.isAuthenticated || !auth.isAdmin) {
    return null;
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[218px_minmax(0,1fr)] xl:gap-7">
      <AdminSidebar />
      <div className="admin-content min-w-0 space-y-5">{children}</div>
    </div>
  );
}

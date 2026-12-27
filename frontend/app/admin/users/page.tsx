"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SectionHeading } from "@/components/ui/section-heading";
import { Select } from "@/components/ui/select";
import { adminApi } from "@/lib/api/services";
import { getErrorMessage } from "@/lib/api/client";
import type { AdminUserDetail, AdminUserSummary, PaginationMeta, UserRole, UserStatus } from "@/lib/api/types";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useRequireAuth } from "@/hooks/use-require-auth";

export default function AdminUsersPage() {
  const auth = useRequireAuth({ adminOnly: true });
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [selectedUser, setSelectedUser] = useState<AdminUserDetail | null>(null);
  const [roleFilter, setRoleFilter] = useState<UserRole | "">("");
  const [search, setSearch] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchUsers = async (page = 1) => {
    if (!auth.accessToken) {
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const response = await adminApi.getUsers(auth.accessToken, {
        page,
        limit: 12,
        search: search || undefined,
        role: roleFilter || undefined
      });
      setUsers(response.data);
      setMeta(response.meta);
    } catch (loadError) {
      setError(getErrorMessage(loadError, "Chưa tải được người dùng"));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!auth.accessToken) {
      return;
    }
    void fetchUsers(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.accessToken, roleFilter]);

  const updateRole = async (userId: string, role: UserRole) => {
    if (!auth.accessToken) {
      return;
    }
    setBusyUserId(userId);
    setError(null);
    try {
      const saved = await adminApi.updateUserRole(auth.accessToken, userId, role);
      setUsers((previous) => previous.map((user) => user.id === userId ? { ...user, role: saved.role } : user));
      setSelectedUser((previous) => previous?.id === userId ? { ...previous, role: saved.role } : previous);
    } catch (updateError) {
      setError(getErrorMessage(updateError, "Chưa cập nhật được vai trò"));
    } finally {
      setBusyUserId(null);
    }
  };

  const updateStatus = async (userId: string, status: UserStatus) => {
    if (!auth.accessToken) {
      return;
    }
    setBusyUserId(userId);
    setError(null);
    try {
      const saved = await adminApi.updateUserStatus(auth.accessToken, userId, status);
      setUsers((previous) => previous.map((user) => user.id === userId ? { ...user, status: saved.status } : user));
      setSelectedUser((previous) => previous?.id === userId ? { ...previous, status: saved.status } : previous);
    } catch (updateError) {
      setError(getErrorMessage(updateError, "Chưa cập nhật được trạng thái"));
    } finally {
      setBusyUserId(null);
    }
  };

  const showUserDetail = async (userId: string) => {
    if (!auth.accessToken) {
      return;
    }
    try {
      const response = await adminApi.getUserById(auth.accessToken, userId);
      setSelectedUser(response);
    } catch (detailError) {
      setError(getErrorMessage(detailError, "Chưa tải được chi tiết tài khoản"));
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeading
        title="Quản lý người dùng"
        description="Xem hoạt động tài khoản, cập nhật vai trò và trạng thái."
      />

      <Card className="flex flex-col gap-2 md:flex-row">
        <Input
          aria-label="Tìm theo tên hoặc email"
          placeholder="Tìm theo tên hoặc email…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <div className="w-full md:w-52">
          <Select
            aria-label="Lọc theo vai trò"
            value={roleFilter}
            onChange={(event) => setRoleFilter(event.target.value as UserRole | "")}
          >
            <option value="">Tất cả vai trò</option>
            <option value="customer">Khách hàng</option>
            <option value="admin">Quản trị viên</option>
          </Select>
        </div>
        <Button variant="ghost" onClick={() => void fetchUsers(1)}>
          Lọc
        </Button>
      </Card>

      {error ? <Card role="alert" className="border-rose-200 bg-rose-50 py-3 text-sm text-rose-700">{error}</Card> : null}

      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <Card className="space-y-3">
          {isLoading ? (
            <p className="text-sm text-slate">Đang tải người dùng…</p>
          ) : users.length === 0 ? (
            <p className="text-sm text-slate">Không tìm thấy người dùng.</p>
          ) : (
            users.map((user) => (
              <div
                key={user.id}
                className="flex flex-col gap-2 rounded-xl border border-slate/20 bg-cloud p-3 lg:flex-row lg:items-center lg:justify-between"
              >
                <div>
                  <p className="font-semibold text-ink">{user.fullName}</p>
                  <p className="text-xs text-slate">{user.email}</p>
                  <p className="text-xs text-slate">
                    Số đơn {user.orderCount} | Chi tiêu {formatCurrency(user.totalSpent)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    aria-label={`Vai trò của ${user.fullName}`}
                    className="w-32"
                    value={user.role}
                    disabled={Boolean(busyUserId)}
                    onChange={(event) => void updateRole(user.id, event.target.value as UserRole)}
                  >
                    <option value="customer">Khách hàng</option>
                    <option value="admin">Quản trị viên</option>
                  </Select>
                  <Select
                    aria-label={`Trạng thái của ${user.fullName}`}
                    className="w-32"
                    value={user.status}
                    disabled={Boolean(busyUserId)}
                    onChange={(event) => void updateStatus(user.id, event.target.value as UserStatus)}
                  >
                    <option value="active">Đang hoạt động</option>
                    <option value="inactive">Đã khóa</option>
                  </Select>
                  <Button size="sm" variant="ghost" onClick={() => void showUserDetail(user.id)}>
                    Chi tiết
                  </Button>
                </div>
              </div>
            ))
          )}
        </Card>

        <Card className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-[0.17em] text-slate">Chi tiết tài khoản</p>
          {selectedUser ? (
            <div className="space-y-2 text-sm">
              <p className="font-semibold text-ink">{selectedUser.fullName}</p>
              <p className="text-slate">{selectedUser.email}</p>
              <p className="text-slate">Điện thoại {selectedUser.phone || "Chưa cập nhật"}</p>
              <p className="text-slate">
                Ngày tham gia <span className="text-ink">{formatDate(selectedUser.createdAt)}</span>
              </p>
              <div className="rounded-xl border border-slate/20 bg-cloud p-3">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate">Lịch sử đơn hàng</p>
                <p className="text-slate">Tổng đơn {selectedUser.orderHistory.totalOrders}</p>
                <p className="text-slate">
                  Tổng chi tiêu {formatCurrency(selectedUser.orderHistory.totalSpent)}
                </p>
                <p className="text-slate">
                  Doanh thu từ đơn hoàn tất {formatCurrency(selectedUser.orderHistory.completedRevenue)}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate">Chọn một người dùng để xem chi tiết.</p>
          )}
        </Card>
      </div>

      {meta && meta.totalPages > 1 ? (
        <div className="flex items-center justify-between rounded-xl2 border border-slate/20 bg-cloud p-3">
          <Button variant="ghost" disabled={meta.page <= 1} onClick={() => void fetchUsers(meta.page - 1)}>
            Trang trước
          </Button>
          <p className="text-sm font-semibold text-slate">
            Trang {meta.page} / {meta.totalPages}
          </p>
          <Button
            variant="ghost"
            disabled={meta.page >= meta.totalPages}
            onClick={() => void fetchUsers(meta.page + 1)}
          >
            Trang sau
          </Button>
        </div>
      ) : null}
    </div>
  );
}

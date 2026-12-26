"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SectionHeading } from "@/components/ui/section-heading";
import { authApi } from "@/lib/api/services";
import { getErrorMessage } from "@/lib/api/client";

function ResetPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tokenFromUrl = searchParams.get("token") ?? "";

  const [token, setToken] = useState(tokenFromUrl);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (tokenFromUrl) {
      setToken(tokenFromUrl);
    }
  }, [tokenFromUrl]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (newPassword.length < 6) {
      setError("Mật khẩu mới cần tối thiểu 6 ký tự.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Mật khẩu xác nhận không khớp.");
      return;
    }
    if (!token.trim()) {
      setError("Thiếu mã token đặt lại mật khẩu.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await authApi.resetPassword(token.trim(), newPassword);
      setSuccess(res.message || "Đặt lại mật khẩu thành công.");
      setTimeout(() => router.push("/login"), 1200);
    } catch (err) {
      setError(getErrorMessage(err, "Token không hợp lệ hoặc đã hết hạn"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg">
      <Card className="space-y-6">
        <SectionHeading
          eyebrow="Bảo mật tài khoản"
          title="Đặt lại mật khẩu"
          description="Nhập mã xác thực và mật khẩu mới cho tài khoản của bạn."
        />

        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-[0.14em] text-slate">
              Reset Token
            </label>
            <Input
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Dán mã token nhận được..."
              className="font-mono text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-[0.14em] text-slate">
              Mật khẩu mới
            </label>
            <Input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-[0.14em] text-slate">
              Xác nhận mật khẩu mới
            </label>
            <Input
              type="password"
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>

          {error && <p className="text-sm font-semibold text-rose-700">{error}</p>}
          {success && (
            <p className="text-sm font-semibold text-emerald-700">
              {success} Đang chuyển về trang đăng nhập...
            </p>
          )}

          <Button type="submit" loading={isSubmitting} className="w-full">
            Xác nhận đặt lại mật khẩu
          </Button>
        </form>

        <p className="text-sm text-slate">
          Chưa có mã token?{" "}
          <Link href="/forgot-password" className="font-semibold text-ink underline">
            Gửi lại yêu cầu
          </Link>
        </p>
      </Card>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <Card className="mx-auto max-w-lg py-14 text-center text-sm text-slate">
          Đang tải trang đặt lại mật khẩu...
        </Card>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}

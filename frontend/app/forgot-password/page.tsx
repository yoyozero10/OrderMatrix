"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { AuthLayout } from "@/components/layout/auth-layout";
import { Input } from "@/components/ui/input";
import { authApi } from "@/lib/api/services";
import { getErrorMessage } from "@/lib/api/client";
import { authPageHref, safeAuthDestination } from "@/lib/auth-navigation";

function ForgotPasswordForm() {
  const next = safeAuthDestination(useSearchParams().get("next"));
  const [email, setEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [devResetToken, setDevResetToken] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);
    setMessage(null);
    setDevResetToken(null);

    try {
      const res = await authApi.forgotPassword(email.trim());
      setMessage(res.message);
      if (res.devResetToken) {
        setDevResetToken(res.devResetToken);
      }
    } catch (err) {
      setError(getErrorMessage(err, "Không thể gửi yêu cầu đặt lại mật khẩu"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>

        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="space-y-1.5">
            <label htmlFor="recovery-email">Email đăng ký</label>
            <Input
              id="recovery-email"
              autoComplete="email"
              type="email"
              required
              placeholder="user@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          {error && <p role="alert" className="text-sm font-semibold text-rose-700">{error}</p>}
          {message && (
            <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-800 space-y-2">
              <p className="font-semibold">{message}</p>
              {devResetToken && (
                <div className="pt-1 border-t border-emerald-200/80 space-y-1.5">
                  <p className="text-[11px] text-emerald-700">
                    Chế độ phát triển (chưa gắn SMTP): bấm trực tiếp link bên dưới để đặt lại mật khẩu.
                  </p>
                  <Link
                    href={authPageHref("/reset-password", next, new URLSearchParams({ token: devResetToken }))}
                    className="inline-block rounded-full bg-moss px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-moss-strong"
                  >
                    Mở trang đặt lại mật khẩu →
                  </Link>
                </div>
              )}
            </div>
          )}

          <Button type="submit" size="lg" loading={isSubmitting} className="w-full">
            Gửi yêu cầu đặt lại mật khẩu
          </Button>
        </form>

        <p className="text-sm text-slate">
          Đã nhớ lại mật khẩu?{" "}
          <Link href={authPageHref("/login", next)} className="font-semibold text-ink underline">
            Quay lại đăng nhập
          </Link>
        </p>
    </>
  );
}

export default function ForgotPasswordPage() {
  return (
    <AuthLayout title="Quên mật khẩu" description="Nhập email tài khoản để nhận liên kết đặt lại mật khẩu. Liên kết có hiệu lực trong 15 phút.">
      <Suspense fallback={<p role="status">Đang tải biểu mẫu…</p>}>
        <ForgotPasswordForm />
      </Suspense>
    </AuthLayout>
  );
}

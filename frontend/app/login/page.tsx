"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { AuthLayout } from "@/components/layout/auth-layout";
import { Input } from "@/components/ui/input";
import { authApi } from "@/lib/api/services";
import { getErrorMessage } from "@/lib/api/client";
import { useAuth } from "@/providers/auth-provider";
import { authPageHref, safeAuthDestination } from "@/lib/auth-navigation";
import { resumeGuestSelection } from "@/lib/checkout-intent";

function LoginForm() {
  const router = useRouter();
  const auth = useAuth();
  const next = safeAuthDestination(useSearchParams().get("next"));

  const [form, setForm] = useState({
    email: "",
    password: ""
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);
    setError(null);

    try {
      const response = await authApi.login(form);
      const merged = await auth.setLoginSession(response);
      if (next === "/checkout" && !resumeGuestSelection(merged)) {
        router.replace("/cart");
        return;
      }
      router.replace(next ?? (response.user.role === "admin" ? "/admin" : "/"));
    } catch (submitError) {
      setError(getErrorMessage(submitError, "Chưa đăng nhập được. Vui lòng thử lại."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>

        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="space-y-1.5">
            <label htmlFor="login-email">Email</label>
            <Input
              id="login-email"
              autoComplete="email"
              type="email"
              required
              value={form.email}
              onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="login-password">Mật khẩu</label>
              <Link
                href={authPageHref("/forgot-password", next)}
                className="text-xs font-semibold text-moss hover:underline"
              >
                Quên mật khẩu?
              </Link>
            </div>
            <Input
              id="login-password"
              autoComplete="current-password"
              type="password"
              required
              value={form.password}
              onChange={(event) => setForm((prev) => ({ ...prev, password: event.target.value }))}
            />
          </div>

          {error ? <p role="alert" className="text-sm font-semibold text-rose-700">{error}</p> : null}

          <Button type="submit" size="lg" loading={isSubmitting} className="w-full">
            Đăng nhập
          </Button>
        </form>

        <p className="text-sm text-slate">
          Chưa có tài khoản?{" "}
          <Link href={authPageHref("/register", next)} className="font-semibold text-ink underline">
            Đăng ký
          </Link>
        </p>
    </>
  );
}

export default function LoginPage() {
  return (
    <AuthLayout title="Đăng nhập" description="Đăng nhập để xem đơn hàng, sản phẩm yêu thích và địa chỉ đã lưu.">
      <Suspense fallback={<p role="status">Đang tải biểu mẫu…</p>}>
        <LoginForm />
      </Suspense>
    </AuthLayout>
  );
}

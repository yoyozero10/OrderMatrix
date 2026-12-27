"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { AuthLayout } from "@/components/layout/auth-layout";
import { Input } from "@/components/ui/input";
import { authApi } from "@/lib/api/services";
import { getErrorMessage } from "@/lib/api/client";
import { authPageHref, safeAuthDestination } from "@/lib/auth-navigation";

function RegisterForm() {
  const router = useRouter();
  const loginUrl = authPageHref("/login", safeAuthDestination(useSearchParams().get("next")));

  const [form, setForm] = useState({
    fullName: "",
    phone: "",
    email: "",
    password: ""
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      const response = await authApi.register(form);
      setSuccess(response.message);
      setTimeout(() => router.push(loginUrl), 900);
    } catch (submitError) {
      setError(getErrorMessage(submitError, "Chưa tạo được tài khoản. Vui lòng thử lại."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>

        <form className="grid gap-4 sm:grid-cols-2" onSubmit={handleSubmit}>
          <div className="sm:col-span-2 space-y-1.5">
            <label htmlFor="register-name">Họ và tên</label>
            <Input
              id="register-name"
              autoComplete="name"
              required
              value={form.fullName}
              onChange={(event) => setForm((prev) => ({ ...prev, fullName: event.target.value }))}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="register-phone">Số điện thoại</label>
            <Input
              id="register-phone"
              type="tel"
              autoComplete="tel"
              required
              value={form.phone}
              onChange={(event) => setForm((prev) => ({ ...prev, phone: event.target.value }))}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="register-email">Email</label>
            <Input
              id="register-email"
              autoComplete="email"
              type="email"
              required
              value={form.email}
              onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))}
            />
          </div>

          <div className="sm:col-span-2 space-y-1.5">
            <label htmlFor="register-password">Mật khẩu</label>
            <Input
              id="register-password"
              autoComplete="new-password"
              type="password"
              required
              minLength={6}
              value={form.password}
              onChange={(event) => setForm((prev) => ({ ...prev, password: event.target.value }))}
            />
          </div>

          {error ? <p role="alert" className="sm:col-span-2 text-sm font-semibold text-rose-700">{error}</p> : null}
          {success ? <p role="status" className="sm:col-span-2 text-sm font-semibold text-emerald-700">{success}</p> : null}

          <Button type="submit" size="lg" loading={isSubmitting} className="sm:col-span-2">
            Đăng ký
          </Button>
        </form>

        <p className="text-sm text-slate">
          Đã có tài khoản?{" "}
          <Link href={loginUrl} className="font-semibold text-ink underline">
            Đăng nhập
          </Link>
        </p>
    </>
  );
}

export default function RegisterPage() {
  return (
    <AuthLayout title="Tạo tài khoản" description="Lưu sản phẩm yêu thích và quản lý đơn hàng cùng OrderMatrix.">
      <Suspense fallback={<p role="status">Đang tải biểu mẫu…</p>}>
        <RegisterForm />
      </Suspense>
    </AuthLayout>
  );
}

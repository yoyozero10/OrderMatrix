"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SectionHeading } from "@/components/ui/section-heading";
import { authApi } from "@/lib/api/services";
import { getErrorMessage } from "@/lib/api/client";

export default function ForgotPasswordPage() {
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
    <div className="mx-auto max-w-lg">
      <Card className="space-y-6">
        <SectionHeading
          eyebrow="Khôi phục tài khoản"
          title="Quên mật khẩu"
          description="Nhập email tài khoản của bạn để nhận liên kết đặt lại mật khẩu (hiệu lực 15 phút)."
        />

        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-[0.14em] text-slate">
              Email đăng ký
            </label>
            <Input
              type="email"
              required
              placeholder="user@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          {error && <p className="text-sm font-semibold text-rose-700">{error}</p>}
          {message && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-800 space-y-2">
              <p className="font-semibold">{message}</p>
              {devResetToken && (
                <div className="pt-1 border-t border-emerald-200/80 space-y-1.5">
                  <p className="text-[11px] text-emerald-700">
                    Chế độ phát triển (chưa gắn SMTP): bấm trực tiếp link bên dưới để đặt lại mật khẩu.
                  </p>
                  <Link
                    href={`/reset-password?token=${encodeURIComponent(devResetToken)}`}
                    className="inline-block rounded-full bg-[#0071e3] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0077ed]"
                  >
                    Mở trang đặt lại mật khẩu →
                  </Link>
                </div>
              )}
            </div>
          )}

          <Button type="submit" loading={isSubmitting} className="w-full">
            Gửi yêu cầu đặt lại mật khẩu
          </Button>
        </form>

        <p className="text-sm text-slate">
          Đã nhớ lại mật khẩu?{" "}
          <Link href="/login" className="font-semibold text-ink underline">
            Quay lại đăng nhập
          </Link>
        </p>
      </Card>
    </div>
  );
}

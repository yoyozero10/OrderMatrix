import Image from "next/image";
import type { ReactNode } from "react";
import { SectionHeading } from "@/components/ui/section-heading";

type AuthLayoutProps = {
  title: string;
  description: string;
  children: ReactNode;
};

export function AuthLayout({ title, description, children }: AuthLayoutProps) {
  return (
    <div className="auth-layout">
      <div className="auth-art">
        <Image src="/images/storefront-cover.jpg" alt="" fill
          sizes="(min-width: 768px) 500px, 1px" />
      </div>
      <section className="auth-form space-y-6">
        <SectionHeading title={title} description={description} />
        {children}
      </section>
    </div>
  );
}

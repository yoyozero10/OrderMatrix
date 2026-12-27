"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";

export function catalogImage(name: string, source?: string | null): string {
  if (!source) return "";
  // These two photographs were assigned to the charger and cable in older demo seeds.
  const seedAccessory = name === "Củ sạc nhanh Apple USB-C" || name === "Cáp sạc MagSafe 3 Apple (2m)";
  const mismatchedDemoPhoto = /^https:\/\/images\.unsplash\.com\/photo-(1609081219090-a6d81d3085bf|1609091839311-d5365f9ff1c5)(\?|$)/;
  return seedAccessory && mismatchedDemoPhoto.test(source) ? "" : source;
}

export function CatalogPhoto({
  source, alt = "", className, sizes, priority = false, thumbnail = false
}: {
  source: string;
  alt?: string;
  className?: string;
  sizes: string;
  priority?: boolean;
  thumbnail?: boolean;
}) {
  const [failed, setFailed] = useState("");
  if (!source || failed === source) {
    return <span className="grid place-items-center gap-2 text-xs text-slate">
      <Icon name="package" width={thumbnail ? 20 : 32} height={thumbnail ? 20 : 32} />
      {!thumbnail && "Chưa có ảnh sản phẩm"}
    </span>;
  }
  const responsive = source.startsWith("https://images.unsplash.com/");
  const imageUrl = (width: number) => {
    const url = new URL(source);
    url.searchParams.set("w", String(width));
    return url.toString();
  };
  const widths = thumbnail ? [96, 192] : [320, 480, 640, 960, 1200];
  const srcSet = responsive ? widths.map((width) => `${imageUrl(width)} ${width}w`).join(", ") : undefined;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={responsive ? imageUrl(thumbnail ? 96 : 640) : source} srcSet={srcSet} sizes={srcSet ? sizes : undefined}
      alt={alt} loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : undefined}
      decoding="async" className={className} onError={() => setFailed(source)} />
  );
}

"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/ui/icon";
import { productApi } from "@/lib/api/services";
import type { ProductListItem } from "@/lib/api/types";
import { formatCurrency } from "@/lib/utils";

type HeroFinish = {
  name: string;
  hex: string;
  glow: string;
  image: string;
};

type HeroSlide = {
  id: string;
  matchKeyword: string;
  shortLabel: string;
  icon: IconName;
  eyebrow: string;
  title: string;
  highlight: string;
  subtitle: string;
  specs: string[];
  fallbackPrice: number;
  finishes: HeroFinish[];
};

const HERO_SLIDES: HeroSlide[] = [
  {
    id: "iphone-16-pro-max",
    matchKeyword: "iphone 16 pro max",
    shortLabel: "iPhone 16 Pro Max",
    icon: "phone",
    eyebrow: "FLAGSHIP · TITAN CẤP 5",
    title: "iPhone 16 Pro Max.",
    highlight: "Đỉnh cao Titan.",
    subtitle:
      "Chip A18 Pro tiến trình 3nm, màn hình 6.9 inch ProMotion 120Hz và hệ thống camera 48MP Fusion quay 4K 120fps Dolby Vision.",
    specs: ["Chip A18 Pro", "6.9\" 120Hz", "256GB – 1TB"],
    fallbackPrice: 34_990_000,
    finishes: [
      {
        name: "Titan Sa Mạc",
        hex: "#c8a787",
        glow: "rgba(214, 168, 120, 0.36)",
        image: "/images/products/iphone-16-pro-max-desert-titanium.webp"
      },
      {
        name: "Titan Tự Nhiên",
        hex: "#aba59b",
        glow: "rgba(186, 182, 170, 0.34)",
        image: "/images/products/iphone-16-pro-max-natural-titanium.webp"
      },
      {
        name: "Titan Trắng",
        hex: "#e5e6e1",
        glow: "rgba(220, 232, 226, 0.34)",
        image: "/images/products/iphone-16-pro-max-white-titanium.webp"
      },
      {
        name: "Titan Đen",
        hex: "#3a3b3e",
        glow: "rgba(92, 158, 128, 0.32)",
        image: "/images/products/iphone-16-pro-max-black-titanium.webp"
      }
    ]
  },
  {
    id: "macbook-pro-16",
    matchKeyword: "macbook pro 16",
    shortLabel: "MacBook Pro 16\"",
    icon: "laptop",
    eyebrow: "WORKSTATION · APPLE SILICON",
    title: "MacBook Pro 16\".",
    highlight: "Sức mạnh tuyệt đối.",
    subtitle:
      "Màn hình Liquid Retina XDR 16.2 inch, cấu hình RAM & SSD linh hoạt chuẩn ma trận thưa và thời lượng pin lên đến 24 giờ.",
    specs: ["Liquid Retina XDR", "RAM 24GB – 48GB", "Pin 24 giờ"],
    fallbackPrice: 64_990_000,
    finishes: [
      {
        name: "Đen Không Gian",
        hex: "#2d2f33",
        glow: "rgba(56, 176, 124, 0.34)",
        image: "/images/products/macbook-pro-16-space-black.webp"
      },
      {
        name: "Bạc",
        hex: "#d6dbe0",
        glow: "rgba(180, 214, 200, 0.36)",
        image: "/images/products/macbook-pro-16-silver.webp"
      }
    ]
  },
  {
    id: "watch-ultra-2",
    matchKeyword: "apple watch ultra 2",
    shortLabel: "Watch Ultra 2",
    icon: "watch",
    eyebrow: "EXTREME · TITAN 49MM",
    title: "Watch Ultra 2.",
    highlight: "Bứt phá giới hạn.",
    subtitle:
      "Vỏ Titanium 49mm chuẩn quân đội MIL-STD 810H, độ sáng kỷ lục 3000 nits cùng 6 tổ hợp màu vỏ và dây đeo chuyên dụng.",
    specs: ["3000 nits", "GPS Tần số kép", "Lặn sâu 40m"],
    fallbackPrice: 21_990_000,
    finishes: [
      {
        name: "Titan Đen · Alpine Loop",
        hex: "#2d3d35",
        glow: "rgba(74, 168, 120, 0.38)",
        image: "/images/products/apple-watch-ultra-2-black-alpine.webp"
      },
      {
        name: "Titan Tự Nhiên · Trail Loop",
        hex: "#8b98a8",
        glow: "rgba(130, 172, 214, 0.34)",
        image: "/images/products/apple-watch-ultra-2-natural-trail.webp"
      },
      {
        name: "Titan Đen · Ocean Band",
        hex: "#243044",
        glow: "rgba(88, 126, 192, 0.36)",
        image: "/images/products/apple-watch-ultra-2-black-titanium.webp"
      },
      {
        name: "Titan Tự Nhiên · Alpine Loop",
        hex: "#b6aa94",
        glow: "rgba(202, 184, 146, 0.35)",
        image: "/images/products/apple-watch-ultra-2-natural-alpine.webp"
      }
    ]
  },
  {
    id: "airpods-max",
    matchKeyword: "airpods max",
    shortLabel: "AirPods Max",
    icon: "headphones",
    eyebrow: "AUDIO · USB-C LOSSLESS",
    title: "AirPods Max.",
    highlight: "Đắm chìm âm thanh.",
    subtitle:
      "Chống ồn chủ động cấp độ phòng thu, Âm thanh Không gian Cá nhân hóa và 5 sắc màu nhôm anodized mới nhất cổng USB-C.",
    specs: ["ANC Chuyên nghiệp", "Spatial Audio", "5 phiên bản màu"],
    fallbackPrice: 13_990_000,
    finishes: [
      {
        name: "Đêm Xanh Thẫm",
        hex: "#2b3240",
        glow: "rgba(92, 134, 196, 0.35)",
        image: "/images/products/airpods-max-midnight.webp"
      },
      {
        name: "Cam",
        hex: "#df7e59",
        glow: "rgba(235, 138, 96, 0.38)",
        image: "/images/products/airpods-max-orange.webp"
      },
      {
        name: "Xanh Dương",
        hex: "#6b88a8",
        glow: "rgba(116, 166, 218, 0.36)",
        image: "/images/products/airpods-max-blue.webp"
      },
      {
        name: "Tím",
        hex: "#9b8eb6",
        glow: "rgba(168, 144, 214, 0.36)",
        image: "/images/products/airpods-max-purple.webp"
      },
      {
        name: "Ánh Sao",
        hex: "#dcd4c4",
        glow: "rgba(222, 212, 186, 0.34)",
        image: "/images/products/airpods-max-starlight.webp"
      }
    ]
  }
];

const AUTOPLAY_MS = 6500;

type HeroShowcaseProps = {
  products: ProductListItem[];
};

export function HeroShowcase({ products }: HeroShowcaseProps) {
  const [catalogProducts, setCatalogProducts] = useState<ProductListItem[]>(products);
  const [activeIndex, setActiveIndex] = useState(0);
  const [finishIndex, setFinishIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0, spotX: 55, spotY: 45 });
  const stageRef = useRef<HTMLElement | null>(null);

  // Ensure all 4 flagship slides resolve their live DB product ID & price (Redis-cached)
  useEffect(() => {
    const allMatched = HERO_SLIDES.every((slide) =>
      catalogProducts.some((p) => p.name.toLowerCase().trim().startsWith(slide.matchKeyword))
    );
    if (allMatched) return;
    let active = true;
    void productApi
      .getProducts({ page: 1, limit: 20 })
      .then((res) => {
        if (active && res.data?.length) setCatalogProducts(res.data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [catalogProducts]);

  const activeSlide = HERO_SLIDES[activeIndex];
  const activeFinish = activeSlide.finishes[finishIndex] ?? activeSlide.finishes[0];

  // Match exact flagship product (startsWith prevents matching "Ốp lưng ... iPhone 16 Pro Max")
  const matchedProduct = useMemo(() => {
    const key = activeSlide.matchKeyword.toLowerCase();
    return (
      catalogProducts.find((p) => p.name.toLowerCase().trim().startsWith(key)) ?? null
    );
  }, [catalogProducts, activeSlide.matchKeyword]);

  const livePrice = matchedProduct
    ? Number(matchedProduct.price ?? matchedProduct.basePrice ?? activeSlide.fallbackPrice)
    : activeSlide.fallbackPrice;

  // Auto-advance slides smoothly unless paused
  useEffect(() => {
    if (isPaused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % HERO_SLIDES.length);
      setFinishIndex(0);
    }, AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [isPaused]);

  const handleSelectSlide = (idx: number) => {
    setActiveIndex(idx);
    setFinishIndex(0);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / rect.width;
    const ry = (e.clientY - rect.top) / rect.height;
    setTilt({
      x: (0.5 - ry) * 8,
      y: (rx - 0.5) * 10,
      spotX: Math.round(rx * 100),
      spotY: Math.round(ry * 100)
    });
  };

  const handlePointerLeave = () => {
    setTilt({ x: 0, y: 0, spotX: 55, spotY: 45 });
    setIsPaused(false);
  };

  const detailHref = matchedProduct ? `/products/${matchedProduct.id}` : "#catalog";

  return (
    <section
      ref={stageRef}
      className="hero-stage"
      aria-labelledby="storefront-title"
      onPointerEnter={() => setIsPaused(true)}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={
        {
          "--hero-glow": activeFinish.glow,
          "--spot-x": `${tilt.spotX}%`,
          "--spot-y": `${tilt.spotY}%`
        } as React.CSSProperties
      }
    >
      {/* Dynamic cursor & ambient finish spotlight */}
      <div className="hero-ambient" aria-hidden="true" />
      <div className="hero-grid-sheen" aria-hidden="true" />

      <div className="hero-main">
        {/* Left: Editorial Copy + Interactive Swatches + CTAs */}
        <div className="hero-copy">
          <div className="hero-eyebrow">
            <span className="hero-live-dot" aria-hidden="true" />
            <span>{activeSlide.eyebrow}</span>
          </div>

          <h1 id="storefront-title" className="hero-title" key={activeSlide.id}>
            {activeSlide.title}
            <span className="hero-title-accent">{activeSlide.highlight}</span>
          </h1>

          <p className="hero-subtitle">{activeSlide.subtitle}</p>

          {/* Compact spec pills */}
          <div className="hero-specs" aria-label="Thông số nổi bật">
            {activeSlide.specs.map((spec) => (
              <span key={spec} className="hero-spec-pill">
                {spec}
              </span>
            ))}
          </div>

          {/* Interactive Finish Switcher right inside the banner */}
          <div className="hero-finishes">
            <div className="hero-finish-row">
              <span className="hero-finish-label">
                Phiên bản: <strong>{activeFinish.name}</strong>
              </span>
              <span className="hero-price tabular-nums">
                Từ {formatCurrency(livePrice)}
              </span>
            </div>
            <div className="hero-swatch-list" role="radiogroup" aria-label="Chọn màu phiên bản">
              {activeSlide.finishes.map((finish, idx) => {
                const isSelected = idx === finishIndex;
                return (
                  <button
                    key={finish.name}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    aria-label={finish.name}
                    title={finish.name}
                    onClick={() => setFinishIndex(idx)}
                    className={`hero-swatch ${isSelected ? "is-active" : ""}`}
                  >
                    <span
                      className="hero-swatch-dot"
                      style={{ backgroundColor: finish.hex }}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="hero-actions">
            {matchedProduct ? (
              <Link className="hero-cta-primary" href={detailHref}>
                Chọn cấu hình ngay <Icon name="arrow" width="17" height="17" />
              </Link>
            ) : (
              <a className="hero-cta-primary" href="#catalog">
                Khám phá sản phẩm <Icon name="arrow" width="17" height="17" />
              </a>
            )}
            <a className="hero-cta-secondary" href="#catalog">
              Xem tất cả 14 dòng Apple
            </a>
          </div>
        </div>

        {/* Right: Floating 3D-tilted Transparent Studio Cutout */}
        <div className="hero-visual">
          <div className="hero-halo" aria-hidden="true" />
          <div
            className="hero-product-rig"
            style={{
              transform: `perspective(1000px) rotateX(${tilt.x.toFixed(2)}deg) rotateY(${tilt.y.toFixed(2)}deg)`
            }}
          >
            <div key={activeSlide.id} className="hero-product-frame">
              {activeSlide.finishes.map((finish, idx) => {
                const isVisible = idx === finishIndex;
                return (
                  <Image
                    key={finish.image}
                    src={finish.image}
                    alt={`${activeSlide.shortLabel} - ${finish.name}`}
                    fill
                    priority={idx === 0}
                    sizes="(min-width: 1024px) 460px, (min-width: 768px) 44vw, 82vw"
                    className={`hero-product-img transition-all duration-500 ease-out ${
                      isVisible
                        ? "opacity-100 scale-100 blur-0"
                        : "opacity-0 scale-95 blur-[6px] pointer-events-none"
                    }`}
                  />
                );
              })}
            </div>
          </div>
          <div className="hero-pedestal-shadow" aria-hidden="true" />
        </div>
      </div>

      {/* Bottom Unified Segmented Flagship Dock */}
      <div className="hero-dock" role="tablist" aria-label="Chọn sản phẩm tiêu điểm">
        {HERO_SLIDES.map((slide, idx) => {
          const isCurrent = idx === activeIndex;
          return (
            <button
              key={slide.id}
              type="button"
              role="tab"
              aria-selected={isCurrent}
              onClick={() => handleSelectSlide(idx)}
              className={`hero-dock-item ${isCurrent ? "is-active" : ""}`}
            >
              <Icon name={slide.icon} width="16" height="16" />
              <span>{slide.shortLabel}</span>
              {isCurrent && !isPaused && (
                <span
                  key={`${slide.id}-progress`}
                  className="hero-dock-progress"
                  style={{ animationDuration: `${AUTOPLAY_MS}ms` }}
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}

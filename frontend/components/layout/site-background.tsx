"use client";

import dynamic from "next/dynamic";
import { useTheme } from "@/providers/theme-provider";

const LineSpiral = dynamic(() => import("@/components/ui/line-spiral"), {
  ssr: false
});

const DARK_SPIRAL_COLORS = ["#daf39c", "#34d399", "#10b981", "#0f766e"];
const LIGHT_SPIRAL_COLORS = ["#14382d", "#215845", "#4c8f6e", "#8bc34a"];

export function SiteBackground() {
  const { isDark } = useTheme();

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden print:hidden"
    >
      <LineSpiral
        lightMode={!isDark}
        colors={isDark ? DARK_SPIRAL_COLORS : LIGHT_SPIRAL_COLORS}
        lines={16}
        layers={3}
        twist={1.4}
        speed={isDark ? 0.38 : 0.35}
        spin={0.18}
        thickness={isDark ? 0.72 : 0.75}
        glow={isDark ? 0.9 : 0.45}
        brightness={isDark ? 0.92 : 0.9}
        fade={isDark ? 0.3 : 0.35}
        opacity={isDark ? 0.72 : 0.46}
        mouseInteraction
        mouseStrength={isDark ? 0.95 : 0.85}
        clickBurst
      />
    </div>
  );
}

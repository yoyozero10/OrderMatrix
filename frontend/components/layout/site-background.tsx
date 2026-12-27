"use client";

import dynamic from "next/dynamic";

const LineSpiral = dynamic(() => import("@/components/ui/line-spiral"), {
  ssr: false
});

const EVERGREEN_SPIRAL_COLORS = ["#14382d", "#215845", "#4c8f6e", "#8bc34a"];

export function SiteBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden print:hidden"
    >
      <LineSpiral
        lightMode
        colors={EVERGREEN_SPIRAL_COLORS}
        lines={16}
        layers={3}
        twist={1.4}
        speed={0.35}
        spin={0.18}
        thickness={0.75}
        glow={0.45}
        brightness={0.9}
        fade={0.35}
        opacity={0.34}
        mouseInteraction
        mouseStrength={0.85}
        clickBurst
      />
    </div>
  );
}

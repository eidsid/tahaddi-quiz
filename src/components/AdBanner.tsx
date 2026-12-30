"use client";

import { useEffect, useRef } from "react";
import { getAdsConfig, isResultBannerEnabled } from "@/lib/ads";

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

interface AdBannerProps {
  /** Override slot ID. Defaults to NEXT_PUBLIC_ADSENSE_RESULT_SLOT_ID. */
  slotId?: string;
  /** Layout format passed to Google AdSense. */
  format?: "auto" | "horizontal" | "rectangle";
  /** Accessible label for the reserved container. */
  ariaLabel?: string;
  /** Optional class name appended to `.safe-ad-slot`. */
  className?: string;
}

/**
 * Child-safe, non-intrusive Google AdSense banner component.
 * Renders a calm placeholder when ads are not yet enabled via env vars.
 */
export function AdBanner({
  slotId,
  format = "auto",
  ariaLabel = "مساحة إعلانية",
  className,
}: AdBannerProps) {
  const pushedRef = useRef(false);
  const cfg = getAdsConfig();
  const effectiveSlot = slotId?.trim() || cfg.resultSlotId;
  const active = cfg.enabled && effectiveSlot.length > 0 && (slotId ? true : isResultBannerEnabled());

  useEffect(() => {
    if (!active || pushedRef.current) return;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
      pushedRef.current = true;
    } catch {
      // Ad blockers or offline mode can throw — fail silently without breaking gameplay.
    }
  }, [active]);

  const wrapperClass = className ? `safe-ad-slot ${className}` : "safe-ad-slot";

  if (!active) {
    return (
      <div className={wrapperClass} aria-label={ariaLabel}>
        مساحة إعلانية آمنة ومناسبة لكل الأعمار (تُفعَّل تلقائياً بعد إضافة معرفات AdSense في متغيرات البيئة)
      </div>
    );
  }

  return (
    <div className={wrapperClass} aria-label={ariaLabel}>
      <ins
        className="adsbygoogle"
        style={{ display: "block", width: "100%" }}
        data-ad-client={cfg.clientId}
        data-ad-slot={effectiveSlot}
        data-ad-format={format}
        data-full-width-responsive="true"
      />
    </div>
  );
}

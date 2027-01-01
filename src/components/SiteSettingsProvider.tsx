"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { SiteSettings } from "@/lib/site-settings";
import type { PaletteId } from "@/lib/themes";

const FALLBACK: SiteSettings = {
  theme: "teal",
  ads: {
    rewardedEnabled: true,
    perDay: 3,
    durationSeconds: 5,
    slotEnabled: false,
    slotText: "مساحة إعلانية آمنة ومناسبة لكل الأعمار",
    slotUrl: "",
  },
};

const SiteSettingsContext = createContext<SiteSettings>(FALLBACK);

function mergeSettings(raw: unknown): SiteSettings {
  if (!raw || typeof raw !== "object") return FALLBACK;
  const value = raw as { theme?: unknown; ads?: Record<string, unknown> };
  const ads = value.ads && typeof value.ads === "object" ? value.ads : {};
  const perDay = Number(ads.perDay);
  const durationSeconds = Number(ads.durationSeconds);
  return {
    theme: typeof value.theme === "string" ? (value.theme as PaletteId) : FALLBACK.theme,
    ads: {
      rewardedEnabled:
        typeof ads.rewardedEnabled === "boolean"
          ? ads.rewardedEnabled
          : FALLBACK.ads.rewardedEnabled,
      perDay:
        Number.isInteger(perDay) && perDay >= 0 && perDay <= 10
          ? perDay
          : FALLBACK.ads.perDay,
      durationSeconds:
        Number.isInteger(durationSeconds) && durationSeconds >= 3 && durationSeconds <= 30
          ? durationSeconds
          : FALLBACK.ads.durationSeconds,
      slotEnabled:
        typeof ads.slotEnabled === "boolean" ? ads.slotEnabled : FALLBACK.ads.slotEnabled,
      slotText:
        typeof ads.slotText === "string" ? ads.slotText.slice(0, 140) : FALLBACK.ads.slotText,
      slotUrl: typeof ads.slotUrl === "string" ? ads.slotUrl.slice(0, 300) : "",
    },
  };
}

/** Tell the provider that the admin changed settings, so the page updates immediately. */
export function announceSiteSettings(settings: SiteSettings): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<SiteSettings>("tahaddi:settings-updated", { detail: settings }));
}

export function SiteSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<SiteSettings>(FALLBACK);

  useEffect(() => {
    let active = true;
    fetch("/api/settings", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { settings?: unknown } | null) => {
        if (active && data?.settings) setSettings(mergeSettings(data.settings));
      })
      .catch(() => undefined);

    const onUpdate = (event: Event) => {
      const custom = event as CustomEvent<SiteSettings>;
      if (custom.detail) setSettings(mergeSettings(custom.detail));
    };
    window.addEventListener("tahaddi:settings-updated", onUpdate);
    return () => {
      active = false;
      window.removeEventListener("tahaddi:settings-updated", onUpdate);
    };
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-palette", settings.theme);
  }, [settings.theme]);

  return <SiteSettingsContext.Provider value={settings}>{children}</SiteSettingsContext.Provider>;
}

export function useSiteSettings(): SiteSettings {
  return useContext(SiteSettingsContext);
}

import { z } from "zod";
import { THEME_IDS, type PaletteId } from "./themes.ts";

export interface AdsSettings {
  /** Rewarded ads inside the store (watch an ad to get a free lifeline) */
  rewardedEnabled: boolean;
  /** Max rewarded ads per player per day */
  perDay: number;
  /** Length of the rewarded ad countdown in seconds */
  durationSeconds: number;
  /** Safe banner slot on the result screen */
  slotEnabled: boolean;
  slotText: string;
  slotUrl: string;
}

export interface SiteSettings {
  theme: PaletteId;
  ads: AdsSettings;
}

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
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

export const siteSettingsSchema = z.object({
  theme: z.enum(THEME_IDS),
  ads: z.object({
    rewardedEnabled: z.boolean(),
    perDay: z.number().int().min(0).max(10),
    durationSeconds: z.number().int().min(3).max(30),
    slotEnabled: z.boolean(),
    slotText: z.string().trim().max(140),
    slotUrl: z
      .string()
      .trim()
      .max(300)
      .refine(
        (value) => value === "" || /^https?:\/\/[^\s]+$/i.test(value),
        { message: "رابط الإعلان يجب أن يبدأ بـ http:// أو https://" }
      ),
  }),
});

export function sanitizeSiteSettings(input: unknown): SiteSettings {
  const parsed = siteSettingsSchema.safeParse(input);
  if (parsed.success) {
    return parsed.data;
  }

  // Safe partial merge for older or corrupted stored data.
  const raw = (input && typeof input === "object" ? input : {}) as {
    theme?: unknown;
    ads?: Record<string, unknown>;
  };
  const adsRaw = (raw.ads && typeof raw.ads === "object" ? raw.ads : {}) as Record<string, unknown>;
  const defaults = DEFAULT_SITE_SETTINGS;

  const theme = (THEME_IDS as string[]).includes(String(raw.theme))
    ? (raw.theme as PaletteId)
    : defaults.theme;
  const perDay = Number(adsRaw.perDay);
  const durationSeconds = Number(adsRaw.durationSeconds);
  const slotUrl = typeof adsRaw.slotUrl === "string" ? adsRaw.slotUrl.trim() : "";

  return {
    theme,
    ads: {
      rewardedEnabled:
        typeof adsRaw.rewardedEnabled === "boolean"
          ? adsRaw.rewardedEnabled
          : defaults.ads.rewardedEnabled,
      perDay:
        Number.isInteger(perDay) && perDay >= 0 && perDay <= 10 ? perDay : defaults.ads.perDay,
      durationSeconds:
        Number.isInteger(durationSeconds) && durationSeconds >= 3 && durationSeconds <= 30
          ? durationSeconds
          : defaults.ads.durationSeconds,
      slotEnabled:
        typeof adsRaw.slotEnabled === "boolean"
          ? adsRaw.slotEnabled
          : defaults.ads.slotEnabled,
      slotText:
        typeof adsRaw.slotText === "string"
          ? adsRaw.slotText.trim().slice(0, 140)
          : defaults.ads.slotText,
      slotUrl: /^https?:\/\/[^\s]+$/i.test(slotUrl) ? slotUrl.slice(0, 300) : "",
    },
  };
}

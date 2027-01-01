export type PaletteId = "teal" | "ocean" | "royal" | "rose" | "sunset" | "forest";

export interface ThemeMeta {
  id: PaletteId;
  name: string;
  description: string;
  /** Main color used for the swatch in light mode */
  lightColor: string;
  /** Main color used for the swatch in dark mode */
  darkColor: string;
}

export const THEMES: ThemeMeta[] = [
  {
    id: "teal",
    name: "تركواز (الافتراضي)",
    description: "الهوية الأساسية لمنصة تحدي: تركواز هادئ مع لمسة ذهبية.",
    lightColor: "#0b8f94",
    darkColor: "#14b8be",
  },
  {
    id: "ocean",
    name: "محيط أزرق",
    description: "أزرق عميق ومريح للعين مع لمسة سماوية.",
    lightColor: "#1d4ed8",
    darkColor: "#60a5fa",
  },
  {
    id: "royal",
    name: "بنفسجي ملكي",
    description: "بنفسجي أنيق مع لمسة فوشيا.",
    lightColor: "#6d28d9",
    darkColor: "#a78bfa",
  },
  {
    id: "rose",
    name: "وردي دافئ",
    description: "وردي جذاب مع لمسة برتقالية.",
    lightColor: "#be185d",
    darkColor: "#f472b6",
  },
  {
    id: "sunset",
    name: "غروب برتقالي",
    description: "برتقالي غروب مشمس مع لمسة ذهبية.",
    lightColor: "#c2410c",
    darkColor: "#fb923c",
  },
  {
    id: "forest",
    name: "أخضر غابة",
    description: "أخضر هادئ منعش مع لمسة ذهبية.",
    lightColor: "#15803d",
    darkColor: "#4ade80",
  },
];

export const THEME_IDS = THEMES.map((theme) => theme.id) as [PaletteId, ...PaletteId[]];

export function isPaletteId(value: unknown): value is PaletteId {
  return typeof value === "string" && (THEME_IDS as string[]).includes(value);
}

export function getThemeMeta(id: PaletteId): ThemeMeta {
  return THEMES.find((theme) => theme.id === id) ?? THEMES[0];
}

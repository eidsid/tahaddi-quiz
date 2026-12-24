import type { CategoryId, CategoryMeta } from "./types";

export const CATEGORIES: CategoryMeta[] = [
  {
    id: "general",
    name: "ثقافة عامة",
    shortName: "ثقافة",
    description: "معلومات متنوعة وممتعة من حول العالم",
    icon: "Compass",
    accent: "#0ea5a8",
  },
  {
    id: "geography",
    name: "جغرافيا",
    shortName: "جغرافيا",
    description: "دول، عواصم، بحار، ومعالم طبيعية",
    icon: "Globe",
    accent: "#0284c7",
  },
  {
    id: "science",
    name: "علوم وفضاء",
    shortName: "علوم",
    description: "فيزياء، كيمياء، جسم الإنسان، والكون",
    icon: "Atom",
    accent: "#0d9488",
  },
  {
    id: "history",
    name: "تاريخ",
    shortName: "تاريخ",
    description: "حضارات قديمة وأحداث صنعت العالم",
    icon: "Landmark",
    accent: "#d97706",
  },
  {
    id: "animals",
    name: "عالم الحيوان",
    shortName: "حيوانات",
    description: "كائنات مدهشة وطبائع غريبة في الطبيعة",
    icon: "PawPrint",
    accent: "#16a34a",
  },
  {
    id: "sports",
    name: "رياضة",
    shortName: "رياضة",
    description: "كرة القدم، الأولمبياد، والأرقام القياسية",
    icon: "Trophy",
    accent: "#e11d48",
  },
  {
    id: "literature",
    name: "لغة وأدب",
    shortName: "أدب",
    description: "العربية، الشعراء، الروايات، والأمثال",
    icon: "BookOpen",
    accent: "#b45309",
  },
  {
    id: "islamic",
    name: "ثقافة إسلامية",
    shortName: "إسلامية",
    description: "القرآن، السيرة، والعلماء والتاريخ الإسلامي",
    icon: "MoonStar",
    accent: "#059669",
  },
  {
    id: "technology",
    name: "تكنولوجيا",
    shortName: "تقنية",
    description: "الحاسوب، الإنترنت، والابتكارات الحديثة",
    icon: "Cpu",
    accent: "#2563eb",
  },
];

export const CATEGORY_MAP: Record<CategoryId, CategoryMeta> = CATEGORIES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<CategoryId, CategoryMeta>
);

export const VALID_CATEGORY_IDS = new Set<string>(CATEGORIES.map((c) => c.id));

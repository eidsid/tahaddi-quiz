import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "تحدي — اختبر معلوماتك",
    short_name: "تحدي",
    description:
      "منصة أسئلة عربية سريعة وممتعة لكل الأعمار: ثقافة عامة، علوم، تاريخ، جغرافيا، رياضة، لغة وأدب، ثقافة إسلامية، حيوانات، وتكنولوجيا.",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    dir: "rtl",
    lang: "ar",
    background_color: "#f4fafb",
    theme_color: "#0ea5a8",
    icons: [
      {
        src: "/icons/icon-512.jpg",
        sizes: "512x512",
        type: "image/jpeg",
        purpose: "any",
      },
    ],
  };
}

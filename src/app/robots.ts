import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
    "https://tahaddi.example.com";

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/about", "/faq", "/privacy", "/terms", "/contact"],
        disallow: ["/admin", "/api/admin/", "/api/sessions/"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}

import type { Metadata, Viewport } from "next";
import Link from "next/link";
import Script from "next/script";
import { SiteSettingsProvider } from "@/components/SiteSettingsProvider";
import { getAdsConfig } from "@/lib/ads";
import "./globals.css";
import "./admin-tables.css";

export const metadata: Metadata = {
  title: {
    default: "تحدي — اختبر معلوماتك",
    template: "%s | تحدي",
  },
  description:
    "منصة أسئلة عربية سريعة وآمنة لكل الأعمار: ثقافة عامة، علوم، تاريخ، جغرافيا، رياضة، لغة وأدب، ثقافة إسلامية، حيوانات، وتكنولوجيا.",
  applicationName: "تحدي",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/icons/icon-512.jpg",
    apple: "/icons/icon-512.jpg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0b8f94" },
    { media: "(prefers-color-scheme: dark)", color: "#0c171b" },
  ],
};

const themeInitScript = `
(function() {
  try {
    var raw = localStorage.getItem('tahaddi_progress_v1');
    var parsed = raw ? JSON.parse(raw) : null;
    var pref = (parsed && parsed.settings && parsed.settings.theme) || 'auto';
    var resolved = pref === 'auto'
      ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
      : pref;
    document.documentElement.setAttribute('data-theme', resolved);
    if (parsed && parsed.settings && parsed.settings.largeText) {
      document.documentElement.setAttribute('data-large-text', 'true');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const ads = getAdsConfig();
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        {ads.enabled && (
          <Script
            id="google-adsense"
            async
            strategy="afterInteractive"
            crossOrigin="anonymous"
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(ads.clientId)}`}
          />
        )}
        <div className="app-shell">
          <SiteSettingsProvider>{children}</SiteSettingsProvider>
          <footer className="site-footer">
            <div className="footer-inner">
              <div className="footer-links">
                <Link href="/">الرئيسية</Link>
                <Link href="/about">من نحن</Link>
                <Link href="/faq">الأسئلة الشائعة</Link>
                <Link href="/privacy">سياسة الخصوصية</Link>
                <Link href="/terms">شروط الاستخدام</Link>
                <Link href="/contact">تواصل معنا</Link>
              </div>
              <div>© {new Date().getFullYear()} تحدي — منصة أسئلة عربية لكل الأعمار</div>
            </div>
          </footer>
        </div>
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "شروط الاستخدام",
  description: "شروط وقواعد استخدام منصة تحدي للأسئلة العربية.",
};

export default function TermsPage() {
  return (
    <main className="app-container">
      <article className="doc-card">
        <h1>شروط الاستخدام</h1>
        <p>باستخدامك لمنصة <strong>تحدي</strong> فإنك توافق على القواعد البسيطة التالية:</p>

        <ul>
          <li>المحتوى والأسئلة مخصّصة للاستخدام الشخصي والتعليمي والترفيهي المشروع.</li>
          <li>يُمنع سحب بنك الأسئلة آلياً (Scraping) أو إغراق الخادم بطلبات متكررة أو محاولة التلاعب بالنتائج والتحديات.</li>
          <li>نحرص على مراجعة دقة المعلومات باستمرار، لكن إن لاحظت أي خطأ في سؤال يمكنك استخدام زر «بلّغ عن خطأ» لتصحيحه.</li>
          <li>قد نحدّث الميزات أو اقتصاد المساعدات أو الشروط من وقت لآخر لتحسين التجربة وحماية استقرار الخدمة.</li>
        </ul>

        <div style={{ marginTop: 20 }}>
          <Link href="/" className="btn btn-primary btn-sm">
            العودة إلى اللعب
          </Link>
        </div>
      </article>
    </main>
  );
}

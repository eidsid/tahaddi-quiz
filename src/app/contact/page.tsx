import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "تواصل معنا",
  description: "طرق التواصل والإبلاغ عن الأخطاء أو اقتراح أسئلة جديدة لمنصة تحدي.",
};

export default function ContactPage() {
  return (
    <main className="app-container">
      <article className="doc-card">
        <h1>تواصل معنا</h1>
        <p>
          يسعدنا سماع ملاحظاتك واقتراحاتك لتطوير منصة <strong>تحدي</strong> وجعلها أفضل لكل المستخدمين.
        </p>

        <h2>الإبلاغ عن خطأ في سؤال</h2>
        <p>
          أسرع طريقة لتصحيح أي سؤال هي الضغط على زر <strong>«بلّغ عن خطأ»</strong> الظاهر مباشرة بعد الإجابة على السؤال داخل اللعبة.
        </p>

        <h2>الاقتراحات والتعاون</h2>
        <p>
          عند ربط النطاق الرسمي للمنصة، سيُضاف هنا البريد الإلكتروني الرسمي ونموذج التواصل المباشر. وحتى ذلك الحين يمكنك فتح Issue على مستودع المشروع في GitHub لتسجيل الملاحظات أو اقتراح أسئلة جديدة.
        </p>

        <div style={{ marginTop: 20 }}>
          <Link href="/" className="btn btn-primary btn-sm">
            العودة إلى اللعب
          </Link>
        </div>
      </article>
    </main>
  );
}

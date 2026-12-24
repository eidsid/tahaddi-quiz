import Link from "next/link";

export default function NotFound() {
  return (
    <main className="app-container">
      <section className="result-card" style={{ marginTop: 48 }}>
        <div style={{ fontSize: "3.2rem", fontWeight: 800, color: "var(--primary)", lineHeight: 1 }}>
          404
        </div>
        <h1 style={{ margin: "12px 0 8px", fontSize: "1.45rem" }}>الصفحة غير موجودة</h1>
        <p style={{ margin: "0 0 20px", color: "var(--text-muted)" }}>
          يبدو أن الرابط تغيّر أو غير صحيح — ارجع وابدأ جولة أسئلة جديدة!
        </p>
        <Link href="/" className="btn btn-primary">
          العودة للعب الآن
        </Link>
      </section>
    </main>
  );
}

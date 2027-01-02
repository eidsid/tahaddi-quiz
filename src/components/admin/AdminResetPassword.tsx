"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Home, KeyRound } from "lucide-react";

export function AdminResetPassword() {
  const [token, setToken] = useState("");
  const [tokenChecked, setTokenChecked] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    queueMicrotask(() => {
      const params = new URLSearchParams(window.location.search);
      setToken(params.get("token") ?? "");
      setTokenChecked(true);
    });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 10) {
      setError("كلمة السر الجديدة لازم تكون 10 أحرف على الأقل.");
      return;
    }
    if (password !== confirm) {
      setError("كلمتا السر غير متطابقتين.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = (await res.json().catch(() => null)) as { message?: string } | null;
      if (!res.ok) {
        setError(data?.message || "تعذر تغيير كلمة السر. جرّب تطلب رابط جديد.");
        return;
      }
      setDone(true);
      setPassword("");
      setConfirm("");
    } catch {
      setError("تعذر الاتصال بالخادم. جرّب مرة أخرى.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="app-container" style={{ paddingTop: 30 }}>
      <section className="doc-card admin-login">
        <KeyRound size={30} color="var(--warning)" aria-hidden="true" />
        <h1 style={{ fontSize: "1.4rem", margin: "8px 0 4px" }}>إعادة تعيين كلمة السر</h1>
        {!tokenChecked ? (
          <p className="admin-note">جاري التحقق من الرابط...</p>
        ) : done ? (
          <>
            <p style={{ margin: "0 0 14px", color: "var(--success)", fontWeight: 700 }}>
              تم تغيير كلمة السر. تقدر تدخل الآن بكلمة السر الجديدة.
            </p>
            <Link href="/admin" className="btn btn-primary btn-sm">
              <KeyRound size={16} />
              صفحة الدخول
            </Link>
          </>
        ) : !token ? (
          <>
            <p style={{ margin: "0 0 14px", color: "var(--danger)", fontWeight: 700 }}>
              رابط الاسترجاع غير مكتمل. اطلب رابطاً جديداً من صفحة الدخول.
            </p>
            <Link href="/admin" className="btn btn-primary btn-sm">
              <KeyRound size={16} />
              صفحة الدخول
            </Link>
          </>
        ) : (
          <>
            <p style={{ margin: "0 0 14px", color: "var(--text-muted)", fontSize: "0.9rem" }}>
              اكتب كلمة السر الجديدة (10 أحرف على الأقل) وكرّرها للتأكيد.
            </p>
            <form onSubmit={handleSubmit} className="settings-group">
              <input
                id="admin-reset-password-input"
                type="password"
                className="form-input"
                placeholder="كلمة السر الجديدة"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                dir="ltr"
              />
              <input
                id="admin-reset-password-confirm"
                type="password"
                className="form-input"
                placeholder="تأكيد كلمة السر"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                autoComplete="new-password"
                dir="ltr"
              />
              {error && (
                <p style={{ margin: 0, color: "var(--danger)", fontWeight: 700, fontSize: "0.86rem" }}>
                  {error}
                </p>
              )}
              <button
                type="submit"
                id="admin-reset-password-submit"
                className="btn btn-primary"
                disabled={busy}
              >
                {busy ? "جاري الحفظ..." : "تغيير كلمة السر"}
              </button>
            </form>
          </>
        )}
        <Link href="/" className="btn btn-secondary btn-sm" style={{ marginTop: 12 }}>
          <Home size={16} />
          الرئيسية
        </Link>
      </section>
    </main>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";

export interface AdminSessionItem {
  id: string;
  adminId: string;
  email: string;
  name: string;
  role: "owner" | "admin";
  ipHash: string | null;
  createdAt: string;
  expiresAt: string;
}

export interface FailedLoginItem {
  id: string;
  actor: string;
  ip_hash: string | null;
  created_at: string;
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("ar-EG", { dateStyle: "short", timeStyle: "short" });
}

function shortHash(value: string | null): string {
  if (!value) return "—";
  return value.length > 12 ? `${value.slice(0, 12)}…` : value;
}

export function AdminSessionsPanel({
  token,
  onSelfRevoked,
}: {
  token: string;
  onSelfRevoked: () => void;
}) {
  const [sessions, setSessions] = useState<AdminSessionItem[]>([]);
  const [failedLogins, setFailedLogins] = useState<FailedLoginItem[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const loadData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/sessions", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const data = (await res.json().catch(() => null)) as {
        sessions?: AdminSessionItem[];
        failedLogins?: FailedLoginItem[];
        currentSessionId?: string | null;
        message?: string;
      } | null;
      if (!res.ok) {
        setError(data?.message || "تعذر تحميل الجلسات.");
        return;
      }
      setSessions(Array.isArray(data?.sessions) ? data.sessions : []);
      setFailedLogins(Array.isArray(data?.failedLogins) ? data.failedLogins : []);
      setCurrentSessionId(typeof data?.currentSessionId === "string" ? data.currentSessionId : null);
    } catch {
      setError("تعذر الاتصال بالخادم. جرّب مرة أخرى.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    queueMicrotask(() => void loadData());
  }, [loadData]);

  const handleRevoke = async (session: AdminSessionItem) => {
    const isCurrent = session.id === currentSessionId;
    const question = isCurrent
      ? "هذه جلستك الحالية. إنهاؤها هيخرجك من لوحة الإدارة فوراً. تكمل؟"
      : `إنهاء جلسة ${session.email}؟ هتخرج فوراً من جهازها.`;
    if (!window.confirm(question)) return;
    setBusyId(session.id);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/sessions/${encodeURIComponent(session.id)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json().catch(() => null)) as { message?: string } | null;
      if (!res.ok) {
        setMessage({ kind: "error", text: data?.message || "تعذر إنهاء الجلسة." });
        return;
      }
      if (isCurrent) {
        onSelfRevoked();
        return;
      }
      setMessage({ kind: "ok", text: "تم إنهاء الجلسة فوراً." });
      await loadData();
    } catch {
      setMessage({ kind: "error", text: "تعذر الاتصال بالخادم. جرّب مرة أخرى." });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="admin-panel" aria-label="الجلسات والدخول">
      <div className="section-heading" style={{ flexWrap: "wrap", gap: 10 }}>
        <div>
          <h2 className="admin-panel-title" style={{ margin: 0 }}>
            الجلسات والدخول
          </h2>
          <span>الجلسات النشطة حالياً، مع إمكانية إنهاء أي جلسة فوراً، وآخر محاولات الدخول الفاشلة.</span>
        </div>
        <button
          type="button"
          id="sessions-refresh"
          className="btn btn-secondary btn-sm"
          onClick={() => void loadData()}
          disabled={loading}
        >
          <RefreshCw size={17} />
          {loading ? "جاري التحديث..." : "تحديث"}
        </button>
      </div>

      {error && <p style={{ margin: "12px 0", fontWeight: 700, color: "var(--danger)" }}>{error}</p>}
      {message && (
        <p
          style={{
            margin: "12px 0",
            fontWeight: 700,
            color: message.kind === "ok" ? "var(--primary)" : "var(--danger)",
          }}
        >
          {message.text}
        </p>
      )}

      <h3 style={{ margin: "16px 0 0", fontSize: "1.05rem" }}>الجلسات النشطة</h3>
      {loading && sessions.length === 0 && <p className="admin-note">جاري تحميل الجلسات...</p>}
      {!loading && sessions.length === 0 && (
        <p className="admin-note">لا توجد جلسات نشطة حالياً.</p>
      )}
      {sessions.length > 0 && (
        <>
          <p className="admin-table-hint">اسحب الجدول يمينًا أو يسارًا لعرض باقي الأعمدة</p>
          <div className="admin-table-wrap" style={{ marginTop: 10 }}>
            <table className="admin-table" id="sessions-table">
              <thead>
                <tr>
                  <th>البريد</th>
                  <th>الاسم</th>
                  <th>الدور</th>
                  <th>بداية الجلسة</th>
                  <th>تنتهي في</th>
                  <th>بصمة الجهاز</th>
                  <th>إجراء</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((session) => {
                  const isCurrent = session.id === currentSessionId;
                  return (
                    <tr key={session.id}>
                      <td dir="ltr">
                        {session.email}
                        {isCurrent && (
                          <span
                            style={{
                              marginInlineStart: 6,
                              fontSize: "0.76rem",
                              color: "var(--text-muted)",
                            }}
                          >
                            (جلستك الحالية)
                          </span>
                        )}
                      </td>
                      <td>{session.name}</td>
                      <td>{session.role === "owner" ? "مالك" : "أدمن"}</td>
                      <td style={{ whiteSpace: "nowrap" }}>{formatDate(session.createdAt)}</td>
                      <td style={{ whiteSpace: "nowrap" }}>{formatDate(session.expiresAt)}</td>
                      <td dir="ltr" title={session.ipHash ?? undefined}>
                        <code>{shortHash(session.ipHash)}</code>
                      </td>
                      <td>
                        <button
                          type="button"
                          id={`revoke-session-${session.id}`}
                          className="btn btn-secondary btn-sm"
                          disabled={busyId !== null}
                          onClick={() => void handleRevoke(session)}
                        >
                          {busyId === session.id ? "جاري الإنهاء..." : "إخراج"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      <h3 style={{ margin: "22px 0 0", fontSize: "1.05rem" }}>محاولات الدخول الفاشلة</h3>
      {loading && failedLogins.length === 0 && <p className="admin-note">جاري تحميل المحاولات...</p>}
      {!loading && failedLogins.length === 0 && (
        <p className="admin-note">لا توجد محاولات دخول فاشلة مسجلة.</p>
      )}
      {failedLogins.length > 0 && (
        <>
          <p className="admin-table-hint">اسحب الجدول يمينًا أو يسارًا لعرض باقي الأعمدة</p>
          <div className="admin-table-wrap" style={{ marginTop: 10 }}>
            <table className="admin-table" id="failed-logins-table">
              <thead>
                <tr>
                  <th>الوقت</th>
                  <th>البريد المُدخل</th>
                  <th>بصمة الجهاز</th>
                </tr>
              </thead>
              <tbody>
                {failedLogins.map((entry) => (
                  <tr key={entry.id}>
                    <td style={{ whiteSpace: "nowrap" }}>{formatDate(entry.created_at)}</td>
                    <td dir="ltr">{entry.actor}</td>
                    <td dir="ltr" title={entry.ip_hash ?? undefined}>
                      <code>{shortHash(entry.ip_hash)}</code>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";

export interface AuditLogEntry {
  id: string;
  admin_id: string | null;
  actor: string;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  details: string | null;
  created_at: string;
}

const ACTION_LABELS: Record<string, string> = {
  "question.create": "إضافة سؤال",
  "question.delete": "حذف سؤال",
  "report.update": "تحديث حالة بلاغ",
  "settings.update": "تعديل الإعدادات",
  "admin.login": "تسجيل دخول",
  "admin.login_failed": "محاولة دخول فاشلة",
  "admin.logout": "تسجيل خروج",
  "admin.create": "إنشاء حساب إدارة",
  "admin.update": "تعديل حساب إدارة",
  "admin.delete": "حذف حساب إدارة",
};

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("ar-EG", { dateStyle: "short", timeStyle: "medium" });
}

export function AdminAuditPanel({ token }: { token: string }) {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/audit?limit=100", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const data = (await res.json().catch(() => null)) as {
        logs?: AuditLogEntry[];
        message?: string;
      } | null;
      if (!res.ok) {
        setError(data?.message || "تعذر تحميل سجل التغييرات.");
        return;
      }
      setLogs(Array.isArray(data?.logs) ? data.logs : []);
    } catch {
      setError("تعذر الاتصال بالخادم. جرّب مرة أخرى.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    queueMicrotask(() => void loadLogs());
  }, [loadLogs]);

  return (
    <section className="admin-panel" aria-label="سجل التغييرات">
      <div className="section-heading" style={{ flexWrap: "wrap", gap: 10 }}>
        <div>
          <h2 className="admin-panel-title" style={{ margin: 0 }}>
            سجل التغييرات
          </h2>
          <span>آخر 100 عملية تمت من لوحة الإدارة.</span>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => void loadLogs()}
          disabled={loading}
        >
          <RefreshCw size={17} />
          {loading ? "جاري التحديث..." : "تحديث"}
        </button>
      </div>

      {error && (
        <p style={{ margin: "12px 0", fontWeight: 700, color: "var(--danger)" }}>{error}</p>
      )}

      {!error && loading && logs.length === 0 && (
        <p className="admin-note">جاري تحميل السجل...</p>
      )}

      {!error && !loading && logs.length === 0 && (
        <p className="admin-note">لا توجد عمليات مسجلة حتى الآن.</p>
      )}

      {logs.length > 0 && (
        <>
          <p className="admin-table-hint">اسحب الجدول يمينًا أو يسارًا لعرض باقي الأعمدة</p>
          <div className="admin-table-wrap" style={{ marginTop: 14 }}>
          <table className="admin-table">
            <thead>
              <tr>
                <th>الوقت</th>
                <th>الأدمن</th>
                <th>العملية</th>
                <th>العنصر</th>
                <th>التفاصيل</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((entry) => (
                <tr key={entry.id}>
                  <td style={{ whiteSpace: "nowrap" }}>{formatDate(entry.created_at)}</td>
                  <td dir="ltr">{entry.actor}</td>
                  <td>{ACTION_LABELS[entry.action] ?? entry.action}</td>
                  <td style={{ minWidth: 130 }}>
                    {entry.entity_type || entry.entity_id ? (
                      <>
                        <code>{entry.entity_type || "—"}</code>
                        {entry.entity_id && (
                          <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                            <code>{entry.entity_id}</code>
                          </div>
                        )}
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td style={{ minWidth: 240, maxWidth: 360, textAlign: "left" }}>
                    {entry.details ? (
                      <code
                        dir="ltr"
                        style={{ fontSize: "0.76rem", wordBreak: "break-word", overflowWrap: "anywhere" }}
                      >
                        {entry.details}
                      </code>
                    ) : (
                      "—"
                    )}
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

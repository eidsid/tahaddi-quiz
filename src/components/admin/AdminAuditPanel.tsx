"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
  "question.update": "تعديل سؤال",
  "question.delete": "حذف سؤال",
  "question.bulk_import": "استيراد أسئلة",
  "report.update": "تحديث حالة بلاغ",
  "settings.update": "تعديل الإعدادات",
  "admin.login": "تسجيل دخول",
  "admin.login_failed": "محاولة دخول فاشلة",
  "admin.logout": "تسجيل خروج",
  "admin.create": "إنشاء حساب إدارة",
  "admin.update": "تعديل حساب إدارة",
  "admin.delete": "حذف حساب إدارة",
  "admin.session_revoke": "إنهاء جلسة",
  "admin.password_reset_request": "طلب رابط استرجاع كلمة السر",
  "admin.password_reset": "إعادة تعيين كلمة السر",
  "admin.password_reset_failed": "محاولة استرجاع كلمة السر فشلت",
};

const PAGE_LIMIT = 50;

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("ar-EG", { dateStyle: "short", timeStyle: "medium" });
}

function buildAuditUrl(cursor: string | null, action: string, actor: string): string {
  const params = new URLSearchParams({ limit: String(PAGE_LIMIT) });
  if (action) params.set("action", action);
  if (actor) params.set("actor", actor);
  if (cursor) params.set("cursor", cursor);
  return `/api/admin/audit?${params.toString()}`;
}

interface AuditPageResponse {
  logs?: AuditLogEntry[];
  hasMore?: boolean;
  nextCursor?: string | null;
  message?: string;
}

export function AdminAuditPanel({ token }: { token: string }) {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionFilter, setActionFilter] = useState("");
  const [actorInput, setActorInput] = useState("");
  const [actorFilter, setActorFilter] = useState("");
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const requestSeq = useRef(0);

  // Wait a moment before applying the actor filter, so typing does not spam the API.
  useEffect(() => {
    const timer = window.setTimeout(() => setActorFilter(actorInput.trim()), 400);
    return () => window.clearTimeout(timer);
  }, [actorInput]);

  const fetchPage = useCallback(
    async (cursor: string | null, mode: "replace" | "append") => {
      if (!token) return;
      const seq = ++requestSeq.current;
      if (mode === "replace") {
        setLoading(true);
        setError(null);
      } else {
        setLoadingMore(true);
        setError(null);
      }
      try {
        const res = await fetch(buildAuditUrl(cursor, actionFilter, actorFilter), {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        const data = (await res.json().catch(() => null)) as AuditPageResponse | null;
        if (seq !== requestSeq.current) return;
        if (!res.ok) {
          setError(data?.message || "تعذر تحميل سجل التغييرات.");
          if (mode === "replace") {
            setLogs([]);
            setNextCursor(null);
            setHasMore(false);
          }
          return;
        }
        const pageLogs = Array.isArray(data?.logs) ? data.logs : [];
        const cursorValue = typeof data?.nextCursor === "string" ? data.nextCursor : null;
        setLogs((prev) => (mode === "append" ? [...prev, ...pageLogs] : pageLogs));
        setNextCursor(cursorValue);
        setHasMore(Boolean(data?.hasMore) && cursorValue !== null);
      } catch {
        if (seq !== requestSeq.current) return;
        setError("تعذر الاتصال بالخادم. جرّب مرة أخرى.");
      } finally {
        if (seq === requestSeq.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [token, actionFilter, actorFilter]
  );

  useEffect(() => {
    queueMicrotask(() => void fetchPage(null, "replace"));
  }, [fetchPage]);

  const busy = loading || loadingMore;
  const filtered = actionFilter !== "" || actorFilter !== "" || actorInput.trim() !== "";
  const hasActiveFilter = actionFilter !== "" || actorFilter !== "";

  const clearFilters = () => {
    setActionFilter("");
    setActorInput("");
    setActorFilter("");
  };

  return (
    <section className="admin-panel" aria-label="سجل التغييرات">
      <div className="section-heading" style={{ flexWrap: "wrap", gap: 10 }}>
        <div>
          <h2 className="admin-panel-title" style={{ margin: 0 }}>
            سجل التغييرات
          </h2>
          <span>آخر العمليات التي تمت من لوحة الإدارة، مع الفلترة حسب العملية أو الفاعل.</span>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => void fetchPage(null, "replace")}
          disabled={busy}
        >
          <RefreshCw size={17} />
          {loading ? "جاري التحديث..." : "تحديث"}
        </button>
      </div>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end", marginTop: 14 }}>
        <label
          style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: "0.84rem", fontWeight: 700 }}
        >
          العملية
          <select
            id="audit-action-filter"
            className="form-input"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            style={{ minWidth: 180 }}
          >
            <option value="">كل العمليات</option>
            {Object.entries(ACTION_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label
          style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: "0.84rem", fontWeight: 700 }}
        >
          الفاعل (بريد أو رمز)
          <input
            id="audit-actor-filter"
            type="search"
            className="form-input"
            placeholder="مثال: admin@example.com"
            value={actorInput}
            onChange={(e) => setActorInput(e.target.value)}
            dir="ltr"
            style={{ minWidth: 200 }}
          />
        </label>
        {filtered && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={clearFilters}>
            مسح الفلترة
          </button>
        )}
      </div>

      {error && (
        <p style={{ margin: "12px 0", fontWeight: 700, color: "var(--danger)" }}>{error}</p>
      )}

      {!error && loading && logs.length === 0 && (
        <p className="admin-note">جاري تحميل السجل...</p>
      )}

      {!error && !loading && logs.length === 0 && (
        <p className="admin-note">
          {hasActiveFilter ? "لا توجد عمليات مطابقة للفلترة." : "لا توجد عمليات مسجلة حتى الآن."}
        </p>
      )}

      {logs.length > 0 && (
        <>
          <p className="admin-note" style={{ margin: "12px 0 0" }}>
            عرض {logs.length} عملية{hasMore ? " — يوجد المزيد" : ""}
          </p>
          <p className="admin-table-hint">اسحب الجدول يمينًا أو يسارًا لعرض باقي الأعمدة</p>
          <div className="admin-table-wrap" style={{ marginTop: 10 }}>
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
          {hasMore && nextCursor && (
            <div style={{ display: "flex", justifyContent: "center", marginTop: 14 }}>
              <button
                type="button"
                id="audit-load-more"
                className="btn btn-secondary btn-sm"
                onClick={() => void fetchPage(nextCursor, "append")}
                disabled={busy}
              >
                {loadingMore ? "جاري التحميل..." : "حمّل المزيد"}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

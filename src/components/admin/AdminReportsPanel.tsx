"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, RefreshCw, RotateCcw, XCircle } from "lucide-react";
import type { AdminReportRow, ReportStatus } from "@/lib/db";

interface ReportsResponse {
  connected: boolean;
  reports: AdminReportRow[];
  counts: {
    all: number;
    open: number;
    resolved: number;
    dismissed: number;
  };
}

const REASON_LABELS: Record<string, string> = {
  wrong_answer: "إجابة خاطئة",
  typo: "خطأ إملائي",
  unclear: "صياغة غير واضحة",
  duplicate: "سؤال مكرر",
  other: "أخرى",
};

const STATUS_LABELS: Record<ReportStatus, string> = {
  open: "مفتوح",
  resolved: "تم الحل",
  dismissed: "مستبعد",
};

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("ar-EG", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

export function AdminReportsPanel({
  token,
  onReportUpdated,
}: {
  token: string;
  onReportUpdated?: () => void;
}) {
  const [filter, setFilter] = useState<ReportStatus | "all">("open");
  const [data, setData] = useState<ReportsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const loadReports = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/reports?status=${filter}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (res.ok) {
        setData((await res.json()) as ReportsResponse);
      }
    } catch {
      setMessage({ kind: "error", text: "تعذر تحميل قائمة البلاغات." });
    } finally {
      setLoading(false);
    }
  }, [token, filter]);

  useEffect(() => {
    queueMicrotask(() => void loadReports());
  }, [loadReports]);

  const handleStatusChange = async (id: string, nextStatus: ReportStatus) => {
    setBusyId(id);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/reports", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id, status: nextStatus }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { message?: string } | null;
        setMessage({ kind: "error", text: body?.message || "تعذر تحديث حالة البلاغ." });
        return;
      }
      setMessage({
        kind: "ok",
        text: `تم تحديث حالة البلاغ إلى "${STATUS_LABELS[nextStatus]}".`,
      });
      await loadReports();
      onReportUpdated?.();
    } catch {
      setMessage({ kind: "error", text: "تعذر الاتصال بالخادم لتحديث البلاغ." });
    } finally {
      setBusyId(null);
    }
  };

  const counts = data?.counts ?? { all: 0, open: 0, resolved: 0, dismissed: 0 };

  return (
    <section className="admin-panel" aria-label="إدارة البلاغات">
      <div className="section-heading" style={{ flexWrap: "wrap", gap: 10 }}>
        <div>
          <h2 className="admin-panel-title" style={{ margin: 0 }}>
            بلاغات الأسئلة
          </h2>
          <span style={{ fontSize: "0.84rem", color: "var(--text-muted)" }}>
            مفتوحة: {counts.open} • تم الحل: {counts.resolved} • مستبعدة: {counts.dismissed}
          </span>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => void loadReports()}
          disabled={loading}
        >
          <RefreshCw size={16} />
          {loading ? "جاري التحديث..." : "تحديث"}
        </button>
      </div>

      {data && !data.connected && (
        <p className="admin-note" style={{ borderColor: "var(--warning)" }}>
          قاعدة البيانات D1 غير متصلة حالياً، لذا لا توجد بلاغات محفوظة للعرض.
        </p>
      )}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {(
          [
            { id: "open", label: `مفتوحة (${counts.open})` },
            { id: "resolved", label: `تم الحل (${counts.resolved})` },
            { id: "dismissed", label: `مستبعدة (${counts.dismissed})` },
            { id: "all", label: `الكل (${counts.all})` },
          ] as const
        ).map((tabItem) => (
          <button
            key={tabItem.id}
            type="button"
            className={`btn btn-sm ${filter === tabItem.id ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setFilter(tabItem.id)}
          >
            {tabItem.label}
          </button>
        ))}
      </div>

      {message && (
        <p
          className="admin-note"
          style={{
            borderColor: message.kind === "ok" ? "var(--success)" : "var(--danger)",
            color: message.kind === "ok" ? "var(--success)" : "var(--danger)",
          }}
        >
          {message.text}
        </p>
      )}

      {loading && !data ? (
        <p className="admin-note">جاري تحميل البلاغات...</p>
      ) : !data || data.reports.length === 0 ? (
        <p className="admin-note">لا توجد بلاغات في هذا القسم حالياً.</p>
      ) : (
        <div className="admin-report-list">
          {data.reports.map((report) => {
            const status = (report.status as ReportStatus) || "open";
            const isBusy = busyId === report.id;
            return (
              <div key={report.id} className="admin-report-item">
                <div style={{ display: "flex", flexDirection: "column", gap: 4, flex: 1 }}>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                    <code>{report.question_id}</code>
                    <strong>{REASON_LABELS[report.reason] ?? report.reason}</strong>
                    <span className={`report-status status-${status}`}>
                      {STATUS_LABELS[status] ?? status}
                    </span>
                    <small style={{ color: "var(--text-muted)" }}>
                      {formatDate(report.created_at)}
                    </small>
                  </div>
                  {report.note && (
                    <p style={{ margin: 0, fontSize: "0.88rem", color: "var(--text)" }}>
                      {report.note}
                    </p>
                  )}
                </div>

                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {status !== "resolved" && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={isBusy}
                      onClick={() => void handleStatusChange(report.id, "resolved")}
                    >
                      <CheckCircle2 size={15} />
                      تم الحل
                    </button>
                  )}
                  {status !== "dismissed" && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={isBusy}
                      onClick={() => void handleStatusChange(report.id, "dismissed")}
                    >
                      <XCircle size={15} />
                      استبعاد
                    </button>
                  )}
                  {status !== "open" && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={isBusy}
                      onClick={() => void handleStatusChange(report.id, "open")}
                    >
                      <RotateCcw size={15} />
                      إعادة فتح
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

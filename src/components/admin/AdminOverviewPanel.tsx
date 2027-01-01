"use client";

import { useState } from "react";
import { AlertTriangle, ExternalLink, Flag, MessageSquareWarning, PlayCircle } from "lucide-react";

export interface AdminOverviewData {
  questionCount: number;
  databaseAvailable: boolean;
  overview: {
    reports: Array<{
      id: string;
      question_id: string;
      reason: string;
      note: string | null;
      status: string;
      created_at: string;
    }>;
    openReports: number;
    totalReports: number;
    totalSessions: number;
    suspiciousSessions: number;
    dailySessions: number;
  } | null;
}

const REASON_LABELS: Record<string, string> = {
  wrong_answer: "إجابة خاطئة",
  typo: "خطأ إملائي",
  unclear: "صياغة غير واضحة",
  duplicate: "سؤال مكرر",
  other: "أخرى",
};

const STATUS_OPTIONS = [
  { value: "open", label: "مفتوح" },
  { value: "resolved", label: "تم الحل" },
  { value: "dismissed", label: "مستبعد" },
] as const;

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("ar-EG", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

export function AdminOverviewPanel({
  token,
  data,
  loading,
  onRefresh,
  onOpenQuestion,
}: {
  token: string;
  data: AdminOverviewData | null;
  loading: boolean;
  onRefresh: () => void;
  onOpenQuestion: (questionId: string) => void;
}) {
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [statusOverrides, setStatusOverrides] = useState<Record<string, string>>({});
  const [actionError, setActionError] = useState<string | null>(null);

  const handleStatusChange = async (id: string, status: string) => {
    setUpdatingId(id);
    setActionError(null);
    try {
      const res = await fetch("/api/admin/reports", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id, status }),
      });
      const body = (await res.json().catch(() => null)) as { message?: string } | null;
      if (!res.ok) {
        setActionError(body?.message || "تعذر تحديث حالة البلاغ.");
        return;
      }
      setStatusOverrides((prev) => ({ ...prev, [id]: status }));
      onRefresh();
    } catch {
      setActionError("تعذر الاتصال بالخادم. جرّب مرة أخرى.");
    } finally {
      setUpdatingId(null);
    }
  };

  if (loading && !data) {
    return <p className="admin-note">جاري تحميل الإحصائيات...</p>;
  }

  if (!data) {
    return (
      <p className="admin-note">
        تعذر تحميل الإحصائيات. جرّب التحديث بعد قليل.
      </p>
    );
  }

  const overview = data.overview;

  return (
    <section className="admin-panel" aria-label="نظرة عامة">
      <div className="section-heading" style={{ flexWrap: "wrap", gap: 10 }}>
        <h2 className="admin-panel-title" style={{ margin: 0 }}>
          نظرة عامة
        </h2>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onRefresh}>
          تحديث البيانات
        </button>
      </div>

      {!overview && (
        <p className="admin-note" style={{ borderColor: "var(--warning)" }}>
          قاعدة البيانات غير متصلة حالياً، لذلك الإحصائيات والبلاغات غير متاحة. إعدادات الثيم
          والإعلانات تحتاج قاعدة البيانات أيضاً للحفظ.
        </p>
      )}

      <div className="admin-stats-grid">
        <div className="admin-stat-card">
          <PlayCircle size={20} color="var(--primary)" aria-hidden="true" />
          <strong>{overview?.totalSessions ?? "—"}</strong>
          <span>جولة موثّقة</span>
        </div>
        <div className="admin-stat-card">
          <Flag size={20} color="var(--accent)" aria-hidden="true" />
          <strong>{data.questionCount}</strong>
          <span>سؤال في البنك</span>
        </div>
        <div className="admin-stat-card">
          <MessageSquareWarning size={20} color="var(--danger)" aria-hidden="true" />
          <strong>{overview?.openReports ?? "—"}</strong>
          <span>بلاغ مفتوح</span>
        </div>
        <div className="admin-stat-card">
          <AlertTriangle size={20} color="var(--warning)" aria-hidden="true" />
          <strong>{overview?.suspiciousSessions ?? "—"}</strong>
          <span>جولة مشبوهة</span>
        </div>
      </div>

      {overview && (
        <>
          <h3 style={{ margin: "18px 0 8px", fontSize: "1.05rem" }}>
            آخر البلاغات ({overview.totalReports} بلاغ إجمالاً)
          </h3>
          {actionError && (
            <p style={{ margin: "8px 0", fontWeight: 700, color: "var(--danger)" }}>{actionError}</p>
          )}
          {overview.reports.length === 0 ? (
            <p className="admin-note">لا توجد بلاغات حتى الآن.</p>
          ) : (
            <>
            <p className="admin-table-hint">اسحب الجدول يمينًا أو يسارًا لعرض باقي الأعمدة</p>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>السؤال</th>
                    <th>السبب</th>
                    <th>ملاحظة</th>
                    <th>الحالة</th>
                    <th>التاريخ</th>
                    <th>فتح السؤال</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.reports.map((report) => (
                    <tr key={report.id}>
                      <td>
                        <code>{report.question_id}</code>
                      </td>
                      <td>{REASON_LABELS[report.reason] ?? report.reason}</td>
                      <td>{report.note || "—"}</td>
                      <td>
                        <select
                          className="form-select"
                          style={{ minWidth: 120 }}
                          value={statusOverrides[report.id] ?? report.status}
                          disabled={updatingId === report.id}
                          aria-label={`حالة البلاغ عن السؤال ${report.question_id}`}
                          onChange={(e) => void handleStatusChange(report.id, e.target.value)}
                        >
                          {STATUS_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td style={{ whiteSpace: "nowrap" }}>{formatDate(report.created_at)}</td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onOpenQuestion(report.question_id)}
                        >
                          <ExternalLink size={15} />
                          فتح السؤال
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          )}
        </>
      )}
    </section>
  );
}

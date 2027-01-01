"use client";

import { AlertTriangle, Flag, MessageSquareWarning, PlayCircle } from "lucide-react";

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

const STATUS_LABELS: Record<string, string> = {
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

export function AdminOverviewPanel({
  data,
  loading,
  onRefresh,
}: {
  data: AdminOverviewData | null;
  loading: boolean;
  onRefresh: () => void;
}) {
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
                      <td>{STATUS_LABELS[report.status] ?? report.status}</td>
                      <td style={{ whiteSpace: "nowrap" }}>{formatDate(report.created_at)}</td>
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

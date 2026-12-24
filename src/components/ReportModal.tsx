"use client";

import { useState } from "react";
import { Flag, X } from "lucide-react";

interface ReportModalProps {
  open: boolean;
  questionId: string | null;
  questionText: string;
  onClose: () => void;
  onSubmitted: (msg: string) => void;
}

const REASONS = [
  { id: "wrong_answer", label: "الإجابة الصحيحة خاطئة" },
  { id: "typo", label: "خطأ إملائي أو لغوي" },
  { id: "unclear", label: "صياغة السؤال غير واضحة" },
  { id: "duplicate", label: "سؤال مكرر" },
  { id: "other", label: "سبب آخر" },
] as const;

export function ReportModal({
  open,
  questionId,
  questionText,
  onClose,
  onSubmitted,
}: ReportModalProps) {
  const [reason, setReason] = useState<(typeof REASONS)[number]["id"]>("wrong_answer");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open || !questionId) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionId,
          reason,
          note: note.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setError(data.message || "تعذر إرسال البلاغ حالياً. حاول مرة أخرى.");
        return;
      }
      setNote("");
      onSubmitted(data.message || "شكراً لك! تم استلام البلاغ.");
      onClose();
    } catch {
      setError("حدث خطأ في الاتصال بالخادم.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-overlay center-desktop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="bottom-sheet">
        <div className="sheet-handle" aria-hidden="true" />
        <div className="sheet-header">
          <h2 id="report-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Flag size={20} color="var(--danger)" aria-hidden="true" />
            بلّغ عن خطأ
          </h2>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            disabled={submitting}
            aria-label="إغلاق"
          >
            <X size={20} />
          </button>
        </div>

        <p style={{ margin: "0 0 12px", fontSize: "0.88rem", color: "var(--text-muted)" }}>
          {questionText}
        </p>

        <form onSubmit={submit} className="settings-group">
          <div>
            <label htmlFor="report-reason" className="option-row-label">
              سبب البلاغ
            </label>
            <select
              id="report-reason"
              className="form-select"
              value={reason}
              onChange={(e) => setReason(e.target.value as (typeof REASONS)[number]["id"])}
            >
              {REASONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="report-note" className="option-row-label">
              ملاحظة إضافية (اختياري)
            </label>
            <textarea
              id="report-note"
              className="form-textarea"
              maxLength={400}
              placeholder="اكتب التصحيح أو التفاصيل إن وجدت..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          {error && (
            <p style={{ margin: 0, color: "var(--danger)", fontSize: "0.88rem", fontWeight: 700 }}>
              {error}
            </p>
          )}

          <button type="submit" className="btn btn-primary btn-full" disabled={submitting}>
            {submitting ? "جاري الإرسال..." : "إرسال البلاغ"}
          </button>
        </form>
      </div>
    </div>
  );
}

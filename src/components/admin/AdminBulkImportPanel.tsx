"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Upload } from "lucide-react";
import type { Question } from "@/lib/types";
import { parseBulkQuestions, type BulkImportParseResult } from "@/lib/question-import";

export function AdminBulkImportPanel({ token }: { token: string }) {
  const [items, setItems] = useState<Question[]>([]);
  const [raw, setRaw] = useState("");
  const [preview, setPreview] = useState<BulkImportParseResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [feedbackKind, setFeedbackKind] = useState<"ok" | "error">("ok");

  const loadQuestions = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch("/api/admin/questions", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as { questions?: Question[] };
        if (Array.isArray(data?.questions)) setItems(data.questions);
      }
    } catch {
      // Existing questions are optional for duplicate detection.
    }
  }, [token]);

  useEffect(() => {
    queueMicrotask(() => void loadQuestions());
  }, [loadQuestions]);

  const existingIds = useMemo(() => new Set(items.map((q) => q.id.toLowerCase())), [items]);
  const existingTexts = useMemo(
    () => new Set(items.map((q) => q.text.replace(/\s+/g, " ").trim())),
    [items]
  );

  const handlePreview = () => {
    setFeedback(null);
    setPreview(parseBulkQuestions(raw, existingIds, existingTexts));
  };

  const handleImport = async () => {
    if (!preview || preview.validQuestions.length === 0) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/questions/bulk", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ questions: preview.validQuestions }),
      });
      const data = (await res.json().catch(() => null)) as {
        imported?: number;
        message?: string;
      } | null;
      if (!res.ok) {
        setFeedbackKind("error");
        setFeedback(data?.message || "تعذر حفظ الأسئلة في قاعدة البيانات.");
        return;
      }
      setFeedbackKind("ok");
      setFeedback(
        `تم استيراد وحفظ ${data?.imported ?? preview.validQuestions.length} سؤالاً بنجاح وأصبحت ظاهرة في الموقع.`
      );
      setRaw("");
      setPreview(null);
      await loadQuestions();
    } catch {
      setFeedbackKind("error");
      setFeedback("تعذر الاتصال بالخادم. جرّب مرة أخرى.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="admin-panel" aria-label="استيراد أسئلة">
      <div className="section-heading" style={{ flexWrap: "wrap", gap: 10 }}>
        <div>
          <h2 className="admin-panel-title" style={{ margin: 0 }}>
            استيراد أسئلة
          </h2>
          <span>
            الصق أسئلة بصيغة JSON أو CSV، راجع المعاينة، ثم احفظها دفعة واحدة في قاعدة البيانات.
          </span>
        </div>
      </div>

      <p className="admin-note" style={{ marginTop: 12 }}>
        صيغة CSV: <code dir="ltr">id,category,difficulty,text,opt1,opt2,opt3,opt4,correctIndex,explanation[,hint]</code>
      </p>

      <textarea
        id="bulk-import-input"
        className="form-input"
        rows={8}
        dir="ltr"
        placeholder='[{"id":"gen-99","category":"general",...}] أو صفوف CSV'
        value={raw}
        onChange={(e) => {
          setRaw(e.target.value);
          setPreview(null);
        }}
        style={{ width: "100%", marginTop: 10, fontFamily: "monospace" }}
      />

      <div className="btn-row" style={{ marginTop: 10 }}>
        <button
          type="button"
          id="bulk-import-preview"
          className="btn btn-secondary btn-sm"
          onClick={handlePreview}
          disabled={saving || raw.trim().length === 0}
        >
          معاينة
        </button>
        <button
          type="button"
          id="bulk-import-save"
          className="btn btn-primary btn-sm"
          onClick={() => void handleImport()}
          disabled={saving || !preview || preview.validQuestions.length === 0}
        >
          <Upload size={16} />
          {saving
            ? "جاري الحفظ..."
            : `حفظ ${preview?.validQuestions.length ?? 0} سؤال في قاعدة البيانات`}
        </button>
      </div>

      {feedback && (
        <p
          style={{
            margin: "12px 0",
            fontWeight: 700,
            color: feedbackKind === "ok" ? "var(--primary)" : "var(--danger)",
          }}
        >
          {feedback}
        </p>
      )}

      {preview && (
        <div id="bulk-import-preview-result" style={{ marginTop: 12 }}>
          <p className="admin-note">
            المعاينة ({preview.format.toUpperCase()}): صالح للحفظ: {preview.validQuestions.length} • أخطاء:{" "}
            {preview.errors.length}
          </p>
          {preview.errors.slice(0, 8).map((err, idx) => (
            <p key={idx} style={{ margin: "4px 0", color: "var(--danger)", fontSize: "0.84rem" }}>
              صف {err.row}: {err.reason}
            </p>
          ))}
          {preview.errors.length > 8 && (
            <p className="admin-note">...و {preview.errors.length - 8} أخطاء أخرى</p>
          )}
        </div>
      )}
    </section>
  );
}

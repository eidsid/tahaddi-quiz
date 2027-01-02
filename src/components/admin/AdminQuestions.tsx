"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, Plus, RefreshCw, Trash2, Upload } from "lucide-react";
import { QUESTIONS } from "@/data/questions";
import { CATEGORIES, CATEGORY_MAP } from "@/lib/categories";
import { parseBulkQuestions, type BulkImportParseResult } from "@/lib/question-import";
import type { CategoryId, Difficulty, Question } from "@/lib/types";

const DIFF_LABELS: Record<Difficulty, string> = {
  easy: "سهل",
  medium: "متوسط",
  hard: "صعب",
};

export function AdminQuestions({ token }: { token: string }) {
  const [items, setItems] = useState<Question[]>(() => [...QUESTIONS]);
  const [reportedIds, setReportedIds] = useState<Record<string, number>>({});
  const [source, setSource] = useState<"database" | "static" | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [filterCat, setFilterCat] = useState<CategoryId | "all">("all");
  const [filterDiff, setFilterDiff] = useState<Difficulty | "all">("all");
  const [filterReview, setFilterReview] = useState<"all" | "reported" | "no_hint">("all");
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [showBulk, setShowBulk] = useState(false);
  const [bulkRaw, setBulkRaw] = useState("");
  const [bulkPreview, setBulkPreview] = useState<BulkImportParseResult | null>(null);

  const [newText, setNewText] = useState("");
  const [newCat, setNewCat] = useState<CategoryId>("general");
  const [newDiff, setNewDiff] = useState<Difficulty>("easy");
  const [newOpts, setNewOpts] = useState<[string, string, string, string]>(["", "", "", ""]);
  const [newCorrect, setNewCorrect] = useState<0 | 1 | 2 | 3>(0);
  const [newExp, setNewExp] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [feedbackKind, setFeedbackKind] = useState<"ok" | "error">("ok");

  const loadQuestions = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [qRes, rRes] = await Promise.all([
        fetch("/api/admin/questions", {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        }),
        fetch("/api/admin/reports?status=open", {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        }),
      ]);
      if (qRes.ok) {
        const data = (await qRes.json()) as {
          questions?: Question[];
          source?: "database" | "static";
        };
        if (Array.isArray(data.questions)) setItems(data.questions);
        if (data.source) setSource(data.source);
      }
      if (rRes.ok) {
        const rData = (await rRes.json()) as {
          reports?: Array<{ question_id: string }>;
        };
        const map: Record<string, number> = {};
        for (const r of rData.reports ?? []) {
          map[r.question_id] = (map[r.question_id] ?? 0) + 1;
        }
        setReportedIds(map);
      }
    } catch {
      // Keep the bundled bank when the request fails.
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    queueMicrotask(() => void loadQuestions());
  }, [loadQuestions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      const matchCat = filterCat === "all" || item.category === filterCat;
      const matchDiff = filterDiff === "all" || item.difficulty === filterDiff;
      const matchReview =
        filterReview === "all" ||
        (filterReview === "reported" && (reportedIds[item.id] ?? 0) > 0) ||
        (filterReview === "no_hint" && !item.hint);
      const matchQuery =
        !q ||
        item.text.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        item.explanation.toLowerCase().includes(q);
      return matchCat && matchDiff && matchReview && matchQuery;
    });
  }, [items, filterCat, filterDiff, filterReview, reportedIds, search]);

  const counts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const q of items) {
      map[q.category] = (map[q.category] ?? 0) + 1;
    }
    return map;
  }, [items]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newText.trim() || newOpts.some((o) => !o.trim()) || !newExp.trim()) {
      setFeedbackKind("error");
      setFeedback("برجاء إكمال نص السؤال وجميع الاختيارات والشرح.");
      return;
    }
    const nextItem: Question = {
      id: `${newCat.slice(0, 3)}-draft-${Date.now()}`,
      category: newCat,
      difficulty: newDiff,
      text: newText.trim(),
      options: [newOpts[0].trim(), newOpts[1].trim(), newOpts[2].trim(), newOpts[3].trim()],
      correctIndex: newCorrect,
      explanation: newExp.trim(),
    };

    setSaving(true);
    try {
      const res = await fetch("/api/admin/questions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(nextItem),
      });
      const data = (await res.json().catch(() => null)) as { message?: string } | null;
      if (!res.ok) {
        setFeedbackKind("error");
        setFeedback(data?.message || "تعذر حفظ السؤال في قاعدة البيانات.");
        return;
      }
      setItems((prev) => [nextItem, ...prev]);
      setSource("database");
      setNewText("");
      setNewOpts(["", "", "", ""]);
      setNewExp("");
      setShowAdd(false);
      setFeedbackKind("ok");
      setFeedback("تم حفظ السؤال في قاعدة البيانات وأصبح متاحاً في الموقع.");
    } catch {
      setFeedbackKind("error");
      setFeedback("تعذر الاتصال بالخادم. جرّب مرة أخرى.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/questions?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json().catch(() => null)) as { message?: string } | null;
      if (!res.ok) {
        setFeedbackKind("error");
        setFeedback(data?.message || "تعذر حذف السؤال من قاعدة البيانات.");
        return;
      }
      setItems((prev) => prev.filter((item) => item.id !== id));
      setFeedbackKind("ok");
      setFeedback(`تم حذف السؤال ${id} من قاعدة البيانات.`);
    } catch {
      setFeedbackKind("error");
      setFeedback("تعذر الاتصال بالخادم. جرّب مرة أخرى.");
    } finally {
      setSaving(false);
    }
  };

  const handleBulkPreview = (rawText: string) => {
    setBulkRaw(rawText);
    const existingIds = new Set(items.map((i) => i.id));
    const existingTexts = new Set(items.map((i) => i.text));
    setBulkPreview(parseBulkQuestions(rawText, existingIds, existingTexts));
  };

  const handleBulkFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    handleBulkPreview(text);
  };

  const handleBulkSave = async () => {
    if (!bulkPreview || bulkPreview.validQuestions.length === 0) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/questions/bulk", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ questions: bulkPreview.validQuestions }),
      });
      const data = (await res.json().catch(() => null)) as {
        imported?: number;
        message?: string;
      } | null;
      if (!res.ok) {
        setFeedbackKind("error");
        setFeedback(data?.message || "تعذر استيراد الأسئلة إلى قاعدة البيانات.");
        return;
      }
      setItems((prev) => [...bulkPreview.validQuestions, ...prev]);
      setSource("database");
      setBulkRaw("");
      setBulkPreview(null);
      setShowBulk(false);
      setFeedbackKind("ok");
      setFeedback(`تم استيراد وحفظ ${data?.imported ?? bulkPreview.validQuestions.length} سؤالاً بنجاح.`);
    } catch {
      setFeedbackKind("error");
      setFeedback("تعذر الاتصال بالخادم أثناء الاستيراد الجماعي.");
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(items, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tahaddi-questions-${items.length}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <div className="section-heading" style={{ flexWrap: "wrap", gap: 10 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: "1.25rem" }}>بنك الأسئلة</h2>
          <span>
            إجمالي البنك الحالي: {items.length} سؤال — المصدر:{" "}
            {source === "database"
              ? "قاعدة البيانات"
              : source === "static"
                ? "النسخة الاحتياطية داخل الكود"
                : "جاري التحديد..."}
          </span>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => void loadQuestions()}
            disabled={loading}
          >
            <RefreshCw size={17} />
            {loading ? "جاري التحديث..." : "تحديث"}
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              setShowAdd((v) => !v);
              setShowBulk(false);
            }}
          >
            <Plus size={17} />
            إضافة سؤال
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setShowBulk((v) => !v);
              setShowAdd(false);
            }}
          >
            <Upload size={17} />
            استيراد جماعي
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleExport}>
            <Download size={17} />
            تصدير JSON
          </button>
        </div>
      </div>

      <p className="admin-note">
        الأسئلة محفوظة في جدول <code>questions</code> على قاعدة البيانات D1، ويتم نقل البنك
        تلقائياً لأول مرة. الإضافة والحذف هنا يُطبّقان مباشرة على قاعدة البيانات ويظهران في الموقع.
      </p>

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

      {showAdd && (
        <form onSubmit={handleAdd} className="doc-card" style={{ marginTop: 12 }}>
          <h3 style={{ marginTop: 0 }}>إضافة سؤال جديد</h3>
          <div className="settings-group">
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <select
                className="form-select"
                value={newCat}
                onChange={(e) => setNewCat(e.target.value as CategoryId)}
              >
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                className="form-select"
                value={newDiff}
                onChange={(e) => setNewDiff(e.target.value as Difficulty)}
              >
                <option value="easy">سهل</option>
                <option value="medium">متوسط</option>
                <option value="hard">صعب</option>
              </select>
            </div>

            <input
              className="form-input"
              placeholder="نص السؤال..."
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
            />

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              {[0, 1, 2, 3].map((idx) => (
                <input
                  key={idx}
                  className="form-input"
                  placeholder={`الاختيار ${idx + 1}${newCorrect === idx ? " (الصحيح)" : ""}`}
                  value={newOpts[idx]}
                  onChange={(e) => {
                    const copy = [...newOpts] as [string, string, string, string];
                    copy[idx] = e.target.value;
                    setNewOpts(copy);
                  }}
                />
              ))}
            </div>

            <select
              className="form-select"
              value={newCorrect}
              onChange={(e) => setNewCorrect(Number(e.target.value) as 0 | 1 | 2 | 3)}
            >
              <option value={0}>الإجابة الصحيحة: الاختيار 1</option>
              <option value={1}>الإجابة الصحيحة: الاختيار 2</option>
              <option value={2}>الإجابة الصحيحة: الاختيار 3</option>
              <option value={3}>الإجابة الصحيحة: الاختيار 4</option>
            </select>

            <textarea
              className="form-textarea"
              placeholder="شرح قصير ومفيد يظهر بعد الإجابة..."
              value={newExp}
              onChange={(e) => setNewExp(e.target.value)}
            />

            <div className="btn-row">
              <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                {saving ? "جاري الحفظ..." : "حفظ في قاعدة البيانات"}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowAdd(false)}
              >
                إلغاء
              </button>
            </div>
          </div>
        </form>
      )}

      {showBulk && (
        <div className="doc-card" style={{ marginTop: 12 }}>
          <h3 style={{ marginTop: 0 }}>استيراد جماعي (JSON أو CSV)</h3>
          <p className="admin-note" style={{ marginBottom: 10 }}>
            ارفع ملف <code>.json</code> أو <code>.csv</code> أو الصق البيانات مباشرة. أعمدة CSV
            المطلوبة: <code>id,category,difficulty,text,opt1,opt2,opt3,opt4,correctIndex,explanation,hint</code>
          </p>
          <div className="settings-group">
            <input
              type="file"
              accept=".json,.csv,text/csv,application/json"
              onChange={(e) => void handleBulkFile(e)}
            />
            <textarea
              className="form-textarea"
              rows={6}
              placeholder='[{"id":"gen-301","category":"general","difficulty":"easy","text":"...","options":["أ","ب","ج","د"],"correctIndex":0,"explanation":"..."}]'
              value={bulkRaw}
              onChange={(e) => handleBulkPreview(e.target.value)}
            />

            {bulkPreview && (
              <div className="admin-note" style={{ display: "grid", gap: 6 }}>
                <strong>
                  المعاينة ({bulkPreview.format.toUpperCase()}): صالح للحفظ:{" "}
                  {bulkPreview.validQuestions.length} • أخطاء: {bulkPreview.errors.length}
                </strong>
                {bulkPreview.errors.slice(0, 8).map((err, idx) => (
                  <small key={`${err.row}-${idx}`} style={{ color: "var(--danger)" }}>
                    سطر {err.row}: {err.reason}
                  </small>
                ))}
                {bulkPreview.errors.length > 8 && (
                  <small style={{ color: "var(--text-muted)" }}>
                    ...و {bulkPreview.errors.length - 8} أخطاء أخرى
                  </small>
                )}
              </div>
            )}

            <div className="btn-row">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={saving || !bulkPreview || bulkPreview.validQuestions.length === 0}
                onClick={() => void handleBulkSave()}
              >
                {saving
                  ? "جاري الحفظ..."
                  : `حفظ ${bulkPreview?.validQuestions.length ?? 0} سؤال في D1`}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setShowBulk(false);
                  setBulkRaw("");
                  setBulkPreview(null);
                }}
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="admin-filter-row">
        <input
          className="form-input"
          style={{ flex: 1, minWidth: 200 }}
          placeholder="ابحث في نص السؤال أو الشرح أو المعرف..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className="form-select"
          style={{ width: 190 }}
          value={filterCat}
          onChange={(e) => setFilterCat(e.target.value as CategoryId | "all")}
        >
          <option value="all">كل التصنيفات ({items.length})</option>
          {CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({counts[c.id] ?? 0})
            </option>
          ))}
        </select>
        <select
          className="form-select"
          style={{ width: 140 }}
          value={filterDiff}
          onChange={(e) => setFilterDiff(e.target.value as Difficulty | "all")}
        >
          <option value="all">كل الصعوبات</option>
          <option value="easy">سهل</option>
          <option value="medium">متوسط</option>
          <option value="hard">صعب</option>
        </select>
        <select
          className="form-select"
          style={{ width: 170 }}
          value={filterReview}
          onChange={(e) => setFilterReview(e.target.value as "all" | "reported" | "no_hint")}
        >
          <option value="all">كل الحالات</option>
          <option value="reported">عليه بلاغ مفتوح</option>
          <option value="no_hint">بدون تلميح</option>
        </select>
      </div>

      <div className="admin-table-wrap" style={{ marginTop: 14 }}>
        <table className="admin-table">
          <thead>
            <tr>
              <th>المعرف</th>
              <th>التصنيف</th>
              <th>الصعوبة</th>
              <th>السؤال والإجابة الصحيحة</th>
              <th>المراجعة</th>
              <th>حذف</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((q) => {
              const openReports = reportedIds[q.id] ?? 0;
              return (
                <tr key={q.id}>
                  <td>
                    <code>{q.id}</code>
                  </td>
                  <td>{CATEGORY_MAP[q.category].shortName}</td>
                  <td>{DIFF_LABELS[q.difficulty]}</td>
                  <td>
                    <strong>{q.text}</strong>
                    <div style={{ fontSize: "0.8rem", color: "var(--success)", marginTop: 4 }}>
                      ✓ {q.options[q.correctIndex]}
                    </div>
                  </td>
                  <td>
                    {openReports > 0 ? (
                      <span className="report-status status-open">بلاغ ({openReports})</span>
                    ) : (
                      <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>سليم</span>
                    )}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 38, height: 38 }}
                      onClick={() => void handleDelete(q.id)}
                      disabled={saving}
                      aria-label={`حذف السؤال ${q.id}`}
                    >
                      <Trash2 size={16} color="var(--danger)" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

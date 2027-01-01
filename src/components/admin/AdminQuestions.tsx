"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { QUESTIONS } from "@/data/questions";
import { CATEGORIES, CATEGORY_MAP } from "@/lib/categories";
import type { CategoryId, Difficulty, Question } from "@/lib/types";

const DIFF_LABELS: Record<Difficulty, string> = {
  easy: "سهل",
  medium: "متوسط",
  hard: "صعب",
};

export function AdminQuestions({
  token,
  initialSearch = "",
}: {
  token: string;
  initialSearch?: string;
}) {
  const [items, setItems] = useState<Question[]>(() => [...QUESTIONS]);
  const [source, setSource] = useState<"database" | "static" | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [filterCat, setFilterCat] = useState<CategoryId | "all">("all");
  const [search, setSearch] = useState(initialSearch);
  const [showAdd, setShowAdd] = useState(false);

  const [newText, setNewText] = useState("");
  const [newCat, setNewCat] = useState<CategoryId>("general");
  const [newDiff, setNewDiff] = useState<Difficulty>("easy");
  const [newOpts, setNewOpts] = useState<[string, string, string, string]>(["", "", "", ""]);
  const [newCorrect, setNewCorrect] = useState<0 | 1 | 2 | 3>(0);
  const [newExp, setNewExp] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [feedbackKind, setFeedbackKind] = useState<"ok" | "error">("ok");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [editOpts, setEditOpts] = useState<[string, string, string, string]>(["", "", "", ""]);
  const [editCorrect, setEditCorrect] = useState<0 | 1 | 2 | 3>(0);
  const [editExp, setEditExp] = useState("");
  const [editHint, setEditHint] = useState("");
  const editFormRef = useRef<HTMLFormElement>(null);

  const loadQuestions = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch("/api/admin/questions", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as {
          questions?: Question[];
          source?: "database" | "static";
        };
        if (Array.isArray(data.questions)) setItems(data.questions);
        if (data.source) setSource(data.source);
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
      const matchQuery =
        !q ||
        item.text.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        item.explanation.toLowerCase().includes(q);
      return matchCat && matchQuery;
    });
  }, [items, filterCat, search]);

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

  const startEdit = (q: Question) => {
    setEditingId(q.id);
    setEditText(q.text);
    setEditOpts([q.options[0], q.options[1], q.options[2], q.options[3]]);
    setEditCorrect(q.correctIndex);
    setEditExp(q.explanation);
    setEditHint(q.hint ?? "");
    setShowAdd(false);
    setFeedback(null);
    window.requestAnimationFrame(() => {
      editFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId) return;
    const target = items.find((item) => item.id === editingId);
    if (!target) {
      setEditingId(null);
      return;
    }
    if (!editText.trim() || editOpts.some((o) => !o.trim()) || !editExp.trim()) {
      setFeedbackKind("error");
      setFeedback("برجاء إكمال نص السؤال وجميع الاختيارات والشرح.");
      return;
    }
    const hint = editHint.trim();
    const updated: Question = {
      ...target,
      text: editText.trim(),
      options: [
        editOpts[0].trim(),
        editOpts[1].trim(),
        editOpts[2].trim(),
        editOpts[3].trim(),
      ],
      correctIndex: editCorrect,
      explanation: editExp.trim(),
      ...(hint ? { hint } : {}),
    };
    if (!hint) delete updated.hint;

    setSaving(true);
    try {
      const res = await fetch("/api/admin/questions", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(updated),
      });
      const data = (await res.json().catch(() => null)) as { message?: string } | null;
      if (!res.ok) {
        setFeedbackKind("error");
        setFeedback(data?.message || "تعذر حفظ التعديل في قاعدة البيانات.");
        return;
      }
      setItems((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setSource("database");
      setEditingId(null);
      setFeedbackKind("ok");
      setFeedback(`تم حفظ تعديل السؤال ${updated.id} وأصبح التعديل ظاهراً في الموقع.`);
    } catch {
      setFeedbackKind("error");
      setFeedback("تعذر الاتصال بالخادم. جرّب مرة أخرى.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const target = items.find((item) => item.id === id);
    const label = target?.text
      ? `${target.text.slice(0, 60)}${target.text.length > 60 ? "…" : ""}`
      : id;
    if (!window.confirm(`حذف السؤال «${label}»؟ لا يمكن التراجع.`)) return;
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
            onClick={() => setShowAdd((v) => !v)}
          >
            <Plus size={17} />
            إضافة سؤال
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleExport}>
            <Download size={17} />
            تصدير JSON
          </button>
        </div>
      </div>

      <p className="admin-note">
        الأسئلة محفوظة في جدول <code>questions</code> على قاعدة البيانات D1، ويتم نقل البنك
        تلقائياً لأول مرة. الإضافة والتعديل والحذف هنا تُطبّق مباشرة على قاعدة البيانات وتظهر في الموقع.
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

      {editingId && (
        <form
          ref={editFormRef}
          onSubmit={handleEdit}
          className="doc-card"
          style={{ marginTop: 12 }}
          id="admin-question-edit-form"
        >
          <h3 style={{ marginTop: 0 }}>تعديل السؤال <code>{editingId}</code></h3>
          <div className="settings-group">
            <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: "0.84rem", fontWeight: 700 }}>
              نص السؤال
              <input
                id="edit-question-text"
                className="form-input"
                placeholder="نص السؤال..."
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
              />
            </label>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              {[0, 1, 2, 3].map((idx) => (
                <input
                  key={idx}
                  id={`edit-question-option-${idx}`}
                  className="form-input"
                  placeholder={`الاختيار ${idx + 1}${editCorrect === idx ? " (الصحيح)" : ""}`}
                  value={editOpts[idx]}
                  onChange={(e) => {
                    const copy = [...editOpts] as [string, string, string, string];
                    copy[idx] = e.target.value;
                    setEditOpts(copy);
                  }}
                />
              ))}
            </div>

            <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: "0.84rem", fontWeight: 700 }}>
              الإجابة الصحيحة
              <select
                id="edit-question-correct"
                className="form-select"
                value={editCorrect}
                onChange={(e) => setEditCorrect(Number(e.target.value) as 0 | 1 | 2 | 3)}
              >
                <option value={0}>الاختيار 1</option>
                <option value={1}>الاختيار 2</option>
                <option value={2}>الاختيار 3</option>
                <option value={3}>الاختيار 4</option>
              </select>
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: "0.84rem", fontWeight: 700 }}>
              الشرح
              <textarea
                id="edit-question-explanation"
                className="form-textarea"
                placeholder="شرح قصير ومفيد يظهر بعد الإجابة..."
                value={editExp}
                onChange={(e) => setEditExp(e.target.value)}
              />
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: "0.84rem", fontWeight: 700 }}>
              التلميح (اختياري)
              <input
                id="edit-question-hint"
                className="form-input"
                placeholder="تلميح يظهر عند استخدام مساعدة التلميح..."
                value={editHint}
                onChange={(e) => setEditHint(e.target.value)}
              />
            </label>

            <div className="btn-row">
              <button
                type="submit"
                id="edit-question-save"
                className="btn btn-primary btn-sm"
                disabled={saving}
              >
                {saving ? "جاري الحفظ..." : "حفظ التعديل"}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setEditingId(null)}
                disabled={saving}
              >
                إلغاء
              </button>
            </div>
          </div>
        </form>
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
          style={{ width: 200 }}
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
      </div>

      <p className="admin-table-hint">اسحب الجدول يمينًا أو يسارًا لعرض باقي الأعمدة</p>
      <div className="admin-table-wrap" style={{ marginTop: 14 }}>
        <table className="admin-table">
          <thead>
            <tr>
              <th>المعرف</th>
              <th>التصنيف</th>
              <th>الصعوبة</th>
              <th>السؤال والإجابة الصحيحة</th>
              <th>إجراءات</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((q) => (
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
                  <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    <button
                      type="button"
                      id={`edit-question-${q.id}`}
                      className="icon-btn"
                      style={{ width: 38, height: 38 }}
                      onClick={() => startEdit(q)}
                      disabled={saving}
                      aria-label={`تعديل السؤال ${q.id}`}
                    >
                      <Pencil size={16} color="var(--primary)" />
                    </button>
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
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

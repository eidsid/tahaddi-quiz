"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, Plus, RefreshCw, Trash2 } from "lucide-react";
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
              <th>حذف</th>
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
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, UserPlus } from "lucide-react";

export interface AdminAccount {
  id: string;
  email: string;
  name: string;
  role: "owner" | "admin";
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("ar-EG", { dateStyle: "short", timeStyle: "short" });
}

export function AdminAccountsPanel({
  token,
  currentEmail,
}: {
  token: string;
  currentEmail: string;
}) {
  const [admins, setAdmins] = useState<AdminAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const [newEmail, setNewEmail] = useState("");
  const [newName, setNewName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<"owner" | "admin">("admin");

  const [resetId, setResetId] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [recovery, setRecovery] = useState<{
    adminId: string;
    email: string;
    code: string;
    expiresAt: string;
  } | null>(null);

  const loadAdmins = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/accounts", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const data = (await res.json().catch(() => null)) as {
        admins?: AdminAccount[];
        message?: string;
      } | null;
      if (!res.ok) {
        setError(data?.message || "تعذر تحميل الحسابات.");
        return;
      }
      setAdmins(Array.isArray(data?.admins) ? data.admins : []);
    } catch {
      setError("تعذر الاتصال بالخادم. جرّب مرة أخرى.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    queueMicrotask(() => void loadAdmins());
  }, [loadAdmins]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail.trim() || !newName.trim() || newPassword.length < 10) {
      setMessage({
        kind: "error",
        text: "اكتب البريد والاسم، وكلمة السر 10 أحرف على الأقل.",
      });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/accounts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          email: newEmail.trim(),
          name: newName.trim(),
          password: newPassword,
          role: newRole,
        }),
      });
      const data = (await res.json().catch(() => null)) as { message?: string } | null;
      if (!res.ok) {
        setMessage({ kind: "error", text: data?.message || "تعذر إنشاء الحساب." });
        return;
      }
      setNewEmail("");
      setNewName("");
      setNewPassword("");
      setNewRole("admin");
      setMessage({ kind: "ok", text: "تم إنشاء حساب الإدارة." });
      await loadAdmins();
    } catch {
      setMessage({ kind: "error", text: "تعذر الاتصال بالخادم. جرّب مرة أخرى." });
    } finally {
      setBusy(false);
    }
  };

  const patchAccount = async (
    id: string,
    patch: Record<string, unknown>,
    successText: string
  ) => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/accounts/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(patch),
      });
      const data = (await res.json().catch(() => null)) as { message?: string } | null;
      if (!res.ok) {
        setMessage({ kind: "error", text: data?.message || "تعذر تحديث الحساب." });
        return;
      }
      setMessage({ kind: "ok", text: successText });
      await loadAdmins();
    } catch {
      setMessage({ kind: "error", text: "تعذر الاتصال بالخادم. جرّب مرة أخرى." });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (admin: AdminAccount) => {
    if (!window.confirm(`حذف حساب ${admin.email}؟ لا يمكن التراجع.`)) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/accounts/${encodeURIComponent(admin.id)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json().catch(() => null)) as { message?: string } | null;
      if (!res.ok) {
        setMessage({ kind: "error", text: data?.message || "تعذر حذف الحساب." });
        return;
      }
      setMessage({ kind: "ok", text: "تم حذف حساب الإدارة." });
      await loadAdmins();
    } catch {
      setMessage({ kind: "error", text: "تعذر الاتصال بالخادم. جرّب مرة أخرى." });
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateRecovery = async (admin: AdminAccount) => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/accounts/${encodeURIComponent(admin.id)}/recovery-code`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json().catch(() => null)) as {
        code?: string;
        expiresAt?: string;
        message?: string;
      } | null;
      if (!res.ok || !data?.code) {
        setMessage({ kind: "error", text: data?.message || "تعذر إنشاء كود الاسترجاع." });
        return;
      }
      setRecovery({
        adminId: admin.id,
        email: admin.email,
        code: data.code,
        expiresAt: data.expiresAt || "",
      });
      setMessage({ kind: "ok", text: "تم إنشاء كود استرجاع جديد. أي كود قديم لنفس الحساب بقى ملغي." });
    } catch {
      setMessage({ kind: "error", text: "تعذر الاتصال بالخادم. جرّب مرة أخرى." });
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (id: string) => {
    if (resetPassword.length < 10) {
      setMessage({ kind: "error", text: "كلمة السر الجديدة لازم تكون 10 أحرف على الأقل." });
      return;
    }
    await patchAccount(id, { password: resetPassword }, "تم تغيير كلمة السر وإنهاء جلسات الحساب.");
    setResetPassword("");
    setResetId(null);
  };

  return (
    <section className="admin-panel" aria-label="حسابات الإدارة">
      <div className="section-heading" style={{ flexWrap: "wrap", gap: 10 }}>
        <div>
          <h2 className="admin-panel-title" style={{ margin: 0 }}>
            حسابات الإدارة
          </h2>
          <span>أنشئ حسابات دخول بدل مشاركة رمز الإدارة الثابت.</span>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => void loadAdmins()}
          disabled={loading}
        >
          <RefreshCw size={17} />
          {loading ? "جاري التحديث..." : "تحديث"}
        </button>
      </div>

      {error && <p style={{ margin: "12px 0", fontWeight: 700, color: "var(--danger)" }}>{error}</p>}
      {message && (
        <p
          style={{
            margin: "12px 0",
            fontWeight: 700,
            color: message.kind === "ok" ? "var(--primary)" : "var(--danger)",
          }}
        >
          {message.text}
        </p>
      )}

      <form onSubmit={handleCreate} className="doc-card" style={{ marginTop: 12 }}>
        <h3 style={{ marginTop: 0, fontSize: "1.05rem" }}>إنشاء حساب جديد</h3>
        <div className="settings-group">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
            <input
              className="form-input"
              placeholder="البريد الإلكتروني"
              type="email"
              dir="ltr"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              autoComplete="off"
            />
            <input
              className="form-input"
              placeholder="الاسم"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              autoComplete="off"
            />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
            <input
              className="form-input"
              placeholder="كلمة السر (10 أحرف على الأقل)"
              type="password"
              dir="ltr"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
            />
            <select
              className="form-select"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as "owner" | "admin")}
            >
              <option value="admin">أدمن</option>
              <option value="owner">مالك</option>
            </select>
          </div>
          <div className="btn-row">
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
              <UserPlus size={17} />
              {busy ? "جاري الحفظ..." : "إنشاء الحساب"}
            </button>
          </div>
        </div>
      </form>

      {recovery && (
        <div
          className="doc-card"
          style={{ marginTop: 12, borderColor: "var(--warning)" }}
          aria-label="كود الاسترجاع"
        >
          <h3 style={{ marginTop: 0, fontSize: "1.05rem" }}>
            كود استرجاع لحساب <span dir="ltr">{recovery.email}</span>
          </h3>
          <p style={{ margin: "6px 0", fontSize: "1.3rem", fontWeight: 800, letterSpacing: 1 }} dir="ltr">
            <code>{recovery.code}</code>
          </p>
          <p className="admin-note" style={{ margin: 0 }}>
            انسخ الكود وسلّمه لصاحب الحساب. يعمل مرة واحدة فقط، وينتهي{" "}
            {recovery.expiresAt ? formatDate(recovery.expiresAt) : "بعد 24 ساعة"}. لو ضاع، أنشئ كوداً جديداً
            وسيُلغي القديم. صاحب الحساب يستخدمه من زر «نسيت كلمة السر؟» في صفحة دخول `/admin`.
          </p>
        </div>
      )}

      {loading && admins.length === 0 && <p className="admin-note">جاري تحميل الحسابات...</p>}

      {admins.length > 0 && (
        <>
          <p className="admin-table-hint">اسحب الجدول يمينًا أو يسارًا لعرض باقي الأعمدة</p>
          <div className="admin-table-wrap" style={{ marginTop: 14 }}>
          <table className="admin-table">
            <thead>
              <tr>
                <th>البريد</th>
                <th>الاسم</th>
                <th>الدور</th>
                <th>الحالة</th>
                <th>أُنشئ في</th>
                <th>إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {admins.map((admin) => {
                const isSelf = admin.email.toLowerCase() === currentEmail.toLowerCase();
                return (
                  <tr key={admin.id}>
                    <td dir="ltr">
                      {admin.email}
                      {isSelf && (
                        <span style={{ marginInlineStart: 6, fontSize: "0.76rem", color: "var(--text-muted)" }}>
                          (أنت)
                        </span>
                      )}
                    </td>
                    <td>{admin.name}</td>
                    <td>
                      <select
                        className="form-select"
                        style={{ minWidth: 90 }}
                        value={admin.role}
                        disabled={busy}
                        onChange={(e) =>
                          void patchAccount(
                            admin.id,
                            { role: e.target.value },
                            "تم تحديث دور الحساب."
                          )
                        }
                      >
                        <option value="admin">أدمن</option>
                        <option value="owner">مالك</option>
                      </select>
                    </td>
                    <td>{admin.active ? "نشط" : "معطّل"}</td>
                    <td style={{ whiteSpace: "nowrap" }}>{formatDate(admin.createdAt)}</td>
                    <td>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={busy || (isSelf && admin.active)}
                          onClick={() =>
                            void patchAccount(
                              admin.id,
                              { active: !admin.active },
                              admin.active ? "تم تعطيل الحساب." : "تم تفعيل الحساب."
                            )
                          }
                        >
                          {admin.active ? "تعطيل" : "تفعيل"}
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={busy || !admin.active}
                          onClick={() => void handleGenerateRecovery(admin)}
                        >
                          كود استرجاع
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={busy}
                          onClick={() => {
                            setResetId(resetId === admin.id ? null : admin.id);
                            setResetPassword("");
                          }}
                        >
                          تغيير كلمة السر
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={busy || isSelf}
                          onClick={() => void handleDelete(admin)}
                        >
                          حذف
                        </button>
                      </div>
                      {resetId === admin.id && (
                        <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
                          <input
                            className="form-input"
                            style={{ minWidth: 160 }}
                            type="password"
                            dir="ltr"
                            placeholder="كلمة السر الجديدة"
                            value={resetPassword}
                            onChange={(e) => setResetPassword(e.target.value)}
                            autoComplete="new-password"
                          />
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={busy}
                            onClick={() => void handleResetPassword(admin.id)}
                          >
                            حفظ
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </>
      )}
    </section>
  );
}

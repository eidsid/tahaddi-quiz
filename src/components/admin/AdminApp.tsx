"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  HelpCircle,
  History,
  Home,
  KeyRound,
  LogOut,
  Megaphone,
  MessageSquareWarning,
  Palette,
  Save,
  ShieldAlert,
  Upload,
  Users,
} from "lucide-react";
import type { SiteSettings } from "@/lib/site-settings";
import { announceSiteSettings } from "@/components/SiteSettingsProvider";
import { AdminAccountsPanel } from "./AdminAccountsPanel";
import { AdminAdsPanel, AdminThemesPanel } from "./AdminThemesPanel";
import { AdminAuditPanel } from "./AdminAuditPanel";
import { AdminOverviewPanel, type AdminOverviewData } from "./AdminOverviewPanel";
import { AdminQuestions } from "./AdminQuestions";
import { AdminReportsPanel } from "./AdminReportsPanel";
import { AdminBulkImportPanel } from "./AdminBulkImportPanel";
import { AdminSessionsPanel } from "./AdminSessionsPanel";

const TOKEN_STORAGE_KEY = "tahaddi_admin_token";

const DEFAULT_SETTINGS: SiteSettings = {
  theme: "teal",
  ads: {
    rewardedEnabled: true,
    perDay: 3,
    durationSeconds: 5,
    slotEnabled: false,
    slotText: "مساحة إعلانية آمنة ومناسبة لكل الأعمار",
    slotUrl: "",
  },
};

type TabId =
  | "overview"
  | "themes"
  | "ads"
  | "questions"
  | "reports"
  | "bulk"
  | "audit"
  | "sessions"
  | "accounts";

interface AdminActorInfo {
  email: string;
  name: string;
  role: "owner" | "admin";
  source: "token" | "session";
}

const TABS: Array<{ id: TabId; label: string; icon: React.ReactNode; ownerOnly?: boolean }> = [
  { id: "overview", label: "نظرة عامة", icon: <BarChart3 size={17} /> },
  { id: "themes", label: "الثيمات", icon: <Palette size={17} /> },
  { id: "ads", label: "الإعلانات", icon: <Megaphone size={17} /> },
  { id: "questions", label: "الأسئلة", icon: <HelpCircle size={17} /> },
  { id: "reports", label: "البلاغات", icon: <MessageSquareWarning size={17} /> },
  { id: "bulk", label: "استيراد أسئلة", icon: <Upload size={17} /> },
  { id: "audit", label: "سجل التغييرات", icon: <History size={17} /> },
  { id: "sessions", label: "الجلسات والدخول", icon: <KeyRound size={17} />, ownerOnly: true },
  { id: "accounts", label: "الحسابات", icon: <Users size={17} />, ownerOnly: true },
];

function mergeSettings(raw: Partial<SiteSettings> | undefined): SiteSettings {
  if (!raw) return DEFAULT_SETTINGS;
  return {
    theme: raw.theme ?? DEFAULT_SETTINGS.theme,
    ads: { ...DEFAULT_SETTINGS.ads, ...(raw.ads ?? {}) },
  };
}

export function AdminApp() {
  const [token, setToken] = useState("");
  const [tokenInput, setTokenInput] = useState("");
  const [loginMode, setLoginMode] = useState<"account" | "token">("account");
  const [emailInput, setEmailInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [actor, setActor] = useState<AdminActorInfo | null>(null);
  const [authState, setAuthState] = useState<"checking" | "locked" | "ready">("checking");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginBusy, setLoginBusy] = useState(false);
  const [recoverMode, setRecoverMode] = useState(false);
  const [recoverEmail, setRecoverEmail] = useState("");
  const [recoverCode, setRecoverCode] = useState("");
  const [recoverPassword, setRecoverPassword] = useState("");
  const [recoverBusy, setRecoverBusy] = useState(false);
  const [recoverMessage, setRecoverMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const [tab, setTab] = useState<TabId>("overview");
  const [questionSearch, setQuestionSearch] = useState("");
  const [savedSettings, setSavedSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);
  const [draftSettings, setDraftSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);
  const [settingsLoading, setSettingsLoading] = useState(true);

  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);

  const [saveBusy, setSaveBusy] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const dirty = useMemo(
    () => JSON.stringify(savedSettings) !== JSON.stringify(draftSettings),
    [draftSettings, savedSettings]
  );

  // Preview the theme while editing, without saving.
  useEffect(() => {
    if (authState !== "ready") return;
    document.documentElement.setAttribute("data-palette", draftSettings.theme);
  }, [authState, draftSettings.theme]);

  const fetchOverview = useCallback(async (authToken: string) => {
    setOverviewLoading(true);
    try {
      const res = await fetch("/api/admin/overview", {
        headers: { Authorization: `Bearer ${authToken}` },
        cache: "no-store",
      });
      if (res.ok) {
        setOverview((await res.json()) as AdminOverviewData);
      }
    } catch {
      // Keep previous data on network error.
    } finally {
      setOverviewLoading(false);
    }
  }, []);

  const loadAdminData = useCallback(
    async (authToken: string): Promise<boolean> => {
      setSettingsLoading(true);
      try {
        const res = await fetch("/api/admin/settings", {
          headers: { Authorization: `Bearer ${authToken}` },
          cache: "no-store",
        });
        if (!res.ok) {
          const data = (await res.json().catch(() => null)) as { message?: string } | null;
          setLoginError(data?.message || "رمز الإدارة غير صحيح.");
          return false;
        }
        const data = (await res.json()) as { settings?: Partial<SiteSettings> };
        const merged = mergeSettings(data.settings);
        setSavedSettings(merged);
        setDraftSettings(merged);
        setLoginError(null);
        setAuthState("ready");
        void fetchOverview(authToken);
        try {
          const meRes = await fetch("/api/admin/auth/me", {
            headers: { Authorization: `Bearer ${authToken}` },
            cache: "no-store",
          });
          if (meRes.ok) {
            const me = (await meRes.json()) as { actor?: AdminActorInfo };
            if (me.actor) setActor(me.actor);
          }
        } catch {
          // Actor info is optional for the UI; the API still enforces auth.
        }
        return true;
      } catch {
        setLoginError("تعذر الاتصال بالخادم. جرّب مرة أخرى.");
        return false;
      } finally {
        setSettingsLoading(false);
      }
    },
    [fetchOverview]
  );

  // Restore a saved session token on first load.
  useEffect(() => {
    let cancelled = false;
    const restore = async () => {
      const stored = window.sessionStorage.getItem(TOKEN_STORAGE_KEY);
      if (cancelled) return;
      if (!stored) {
        setSettingsLoading(false);
        setAuthState("locked");
        return;
      }
      setToken(stored);
      const ok = await loadAdminData(stored);
      if (!ok && !cancelled) {
        window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
        setToken("");
        setAuthState("locked");
      }
    };
    queueMicrotask(() => void restore());
    return () => {
      cancelled = true;
    };
  }, [loadAdminData]);

  const handleAccountLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = emailInput.trim();
    if (!email || !passwordInput) {
      setLoginError("اكتب البريد الإلكتروني وكلمة السر.");
      return;
    }
    setLoginBusy(true);
    setLoginError(null);
    try {
      const res = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password: passwordInput }),
      });
      const data = (await res.json().catch(() => null)) as {
        token?: string;
        message?: string;
      } | null;
      if (!res.ok || !data?.token) {
        setLoginError(data?.message || "تعذر تسجيل الدخول.");
        return;
      }
      const ok = await loadAdminData(data.token);
      if (ok) {
        setToken(data.token);
        setEmailInput("");
        setPasswordInput("");
        window.sessionStorage.setItem(TOKEN_STORAGE_KEY, data.token);
      }
    } catch {
      setLoginError("تعذر الاتصال بالخادم. جرّب مرة أخرى.");
    } finally {
      setLoginBusy(false);
    }
  };

  const handleRecover = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = recoverEmail.trim();
    if (!email || !recoverCode.trim() || recoverPassword.length < 10) {
      setRecoverMessage({
        kind: "error",
        text: "اكتب البريد وكود الاسترجاع، وكلمة سر جديدة 10 أحرف على الأقل.",
      });
      return;
    }
    setRecoverBusy(true);
    setRecoverMessage(null);
    try {
      const res = await fetch("/api/admin/auth/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code: recoverCode.trim(), password: recoverPassword }),
      });
      const data = (await res.json().catch(() => null)) as { message?: string } | null;
      if (!res.ok) {
        setRecoverMessage({ kind: "error", text: data?.message || "تعذر استرجاع كلمة السر." });
        return;
      }
      setRecoverMode(false);
      setEmailInput(email);
      setRecoverEmail("");
      setRecoverCode("");
      setRecoverPassword("");
      setLoginError(null);
      setRecoverMessage({ kind: "ok", text: "تم تغيير كلمة السر. ادخل بكلمة السر الجديدة." });
    } catch {
      setRecoverMessage({ kind: "error", text: "تعذر الاتصال بالخادم. جرّب مرة أخرى." });
    } finally {
      setRecoverBusy(false);
    }
  };

  const handleTokenLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = tokenInput.trim();
    if (!value) {
      setLoginError("اكتب رمز الإدارة أولاً.");
      return;
    }
    setLoginBusy(true);
    setLoginError(null);
    const ok = await loadAdminData(value);
    setLoginBusy(false);
    if (ok) {
      setToken(value);
      setTokenInput("");
      window.sessionStorage.setItem(TOKEN_STORAGE_KEY, value);
    }
  };

  const handleLogout = () => {
    if (token) {
      void fetch("/api/admin/auth/logout", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => undefined);
    }
    window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken("");
    setActor(null);
    setTab("overview");
    setLoginMode("account");
    setAuthState("locked");
    setOverview(null);
    setSaveMessage(null);
    document.documentElement.setAttribute("data-palette", savedSettings.theme);
  };

  const handleSave = async () => {
    setSaveBusy(true);
    setSaveMessage(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(draftSettings),
      });
      const data = (await res.json().catch(() => null)) as {
        settings?: SiteSettings;
        message?: string;
      } | null;
      if (!res.ok) {
        setSaveMessage({
          kind: "error",
          text: data?.message || "تعذر حفظ الإعدادات. تأكد من قاعدة البيانات والرمز.",
        });
        return;
      }
      const next = mergeSettings(data?.settings ?? draftSettings);
      setSavedSettings(next);
      setDraftSettings(next);
      announceSiteSettings(next);
      setSaveMessage({ kind: "ok", text: "تم حفظ الإعدادات وتطبيقها على الموقع." });
    } catch {
      setSaveMessage({ kind: "error", text: "تعذر الاتصال بالخادم. جرّب مرة أخرى." });
    } finally {
      setSaveBusy(false);
    }
  };

  const handleDiscard = () => {
    setDraftSettings(savedSettings);
    document.documentElement.setAttribute("data-palette", savedSettings.theme);
    setSaveMessage(null);
  };

  if (authState === "checking") {
    return (
      <main className="app-container" style={{ paddingTop: 30 }}>
        <p className="admin-note">جاري التحقق من جلسة الإدارة...</p>
      </main>
    );
  }

  if (authState === "locked") {
    return (
      <main className="app-container" style={{ paddingTop: 30 }}>
        <section className="doc-card admin-login">
          <ShieldAlert size={30} color="var(--warning)" aria-hidden="true" />
          <h1 style={{ fontSize: "1.4rem", margin: "8px 0 4px" }}>لوحة إدارة تحدي</h1>
          <p style={{ margin: "0 0 14px", color: "var(--text-muted)", fontSize: "0.9rem" }}>
            {loginMode === "account"
              ? "ادخل ببريد وكلمة سر حساب الإدارة للتحكم في الموقع ومتابعة البلاغات."
              : "ادخل برمز الإدارة القديم (ADMIN_API_TOKEN)."}
          </p>
          {loginMode === "account" ? (
            recoverMode ? (
            <form onSubmit={handleRecover} className="settings-group">
              <input
                id="admin-recover-email"
                type="email"
                className="form-input"
                placeholder="بريد حساب الإدارة"
                value={recoverEmail}
                onChange={(e) => setRecoverEmail(e.target.value)}
                autoComplete="username"
                dir="ltr"
              />
              <input
                id="admin-recover-code"
                type="text"
                className="form-input"
                placeholder="كود الاسترجاع (مثال: ABCD-EFGH-JKMN)"
                value={recoverCode}
                onChange={(e) => setRecoverCode(e.target.value)}
                autoComplete="one-time-code"
                dir="ltr"
              />
              <input
                id="admin-recover-password"
                type="password"
                className="form-input"
                placeholder="كلمة السر الجديدة (10 أحرف على الأقل)"
                value={recoverPassword}
                onChange={(e) => setRecoverPassword(e.target.value)}
                autoComplete="new-password"
                dir="ltr"
              />
              {recoverMessage && (
                <p
                  style={{
                    margin: 0,
                    color: recoverMessage.kind === "ok" ? "var(--primary)" : "var(--danger)",
                    fontWeight: 700,
                    fontSize: "0.86rem",
                  }}
                >
                  {recoverMessage.text}
                </p>
              )}
              <button type="submit" className="btn btn-primary" disabled={recoverBusy}>
                {recoverBusy ? "جاري التحقق..." : "تغيير كلمة السر"}
              </button>
            </form>
            ) : (
            <form onSubmit={handleAccountLogin} className="settings-group">
              <input
                id="admin-email-input"
                type="email"
                className="form-input"
                placeholder="البريد الإلكتروني"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                autoComplete="username"
                dir="ltr"
              />
              <input
                id="admin-password-input"
                type="password"
                className="form-input"
                placeholder="كلمة السر"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                autoComplete="current-password"
                dir="ltr"
              />
              {loginError && (
                <p style={{ margin: 0, color: "var(--danger)", fontWeight: 700, fontSize: "0.86rem" }}>
                  {loginError}
                </p>
              )}
              {recoverMessage?.kind === "ok" && (
                <p style={{ margin: 0, color: "var(--primary)", fontWeight: 700, fontSize: "0.86rem" }}>
                  {recoverMessage.text}
                </p>
              )}
              <button type="submit" className="btn btn-primary" disabled={loginBusy || settingsLoading}>
                {loginBusy || settingsLoading ? "جاري التحقق..." : "دخول"}
              </button>
            </form>
            )
          ) : (
            <form onSubmit={handleTokenLogin} className="settings-group">
              <input
                id="admin-token-input"
                type="password"
                className="form-input"
                placeholder="رمز الإدارة"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                autoComplete="current-password"
                dir="ltr"
              />
              {loginError && (
                <p style={{ margin: 0, color: "var(--danger)", fontWeight: 700, fontSize: "0.86rem" }}>
                  {loginError}
                </p>
              )}
              <button type="submit" className="btn btn-primary" disabled={loginBusy || settingsLoading}>
                {loginBusy || settingsLoading ? "جاري التحقق..." : "دخول"}
              </button>
            </form>
          )}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
            {loginMode === "account" && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setRecoverMode(!recoverMode);
                  setLoginError(null);
                  setRecoverMessage(null);
                  setRecoverEmail(emailInput);
                }}
              >
                {recoverMode ? "الرجوع لتسجيل الدخول" : "نسيت كلمة السر؟"}
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setLoginMode(loginMode === "account" ? "token" : "account");
                setRecoverMode(false);
                setLoginError(null);
                setRecoverMessage(null);
              }}
            >
              {loginMode === "account" ? "الدخول برمز الإدارة القديم" : "الدخول بحساب إدارة"}
            </button>
          </div>
          <p className="admin-note" style={{ marginTop: 14 }}>
            {loginMode === "account"
              ? "لو لسه بتستخدم الرمز الثابت ADMIN_API_TOKEN، تقدر تدخل بيه من الزر اللي فوق."
              : "الرمز الثابت لسه شغال لحد ما كل الحسابات تتأكد."}
          </p>
          <Link href="/" className="btn btn-secondary btn-sm" style={{ marginTop: 12 }}>
            <Home size={16} />
            الرئيسية
          </Link>
        </section>
      </main>
    );
  }

  const visibleTabs = TABS.filter((item) => !item.ownerOnly || actor?.role === "owner");

  return (
    <main className="app-container page-wide" style={{ paddingTop: 22 }}>
      <div className="section-heading" style={{ flexWrap: "wrap", gap: 10 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: "1.6rem" }}>لوحة الإدارة</h1>
          <span>
            التحكم في المظهر والإعلانات ومتابعة الموقع
            {actor ? ` — ${actor.name || actor.email}` : ""}
          </span>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Link href="/" className="btn btn-secondary btn-sm">
            <Home size={17} />
            الرئيسية
          </Link>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogout}>
            <LogOut size={17} />
            خروج
          </button>
        </div>
      </div>

      <nav className="admin-tabs" aria-label="أقسام لوحة الإدارة">
        {visibleTabs.map((item) => (
          <button
            key={item.id}
            type="button"
            id={`admin-tab-${item.id}`}
            className={`admin-tab ${tab === item.id ? "active" : ""}`}
            aria-current={tab === item.id ? "page" : undefined}
            onClick={() => {
              setQuestionSearch("");
              setTab(item.id);
              setSaveMessage(null);
            }}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </nav>

      <div className="doc-card admin-content">
        {tab === "overview" && (
          <AdminOverviewPanel
            token={token}
            data={overview}
            loading={overviewLoading}
            onRefresh={() => void fetchOverview(token)}
            onOpenQuestion={(questionId) => {
              setQuestionSearch(questionId);
              setTab("questions");
              setSaveMessage(null);
            }}
          />
        )}
        {tab === "themes" && (
          <AdminThemesPanel settings={draftSettings} onChange={setDraftSettings} />
        )}
        {tab === "ads" && <AdminAdsPanel settings={draftSettings} onChange={setDraftSettings} />}
        {tab === "questions" && <AdminQuestions token={token} initialSearch={questionSearch} />}
        {tab === "reports" && (
          <AdminReportsPanel token={token} onReportUpdated={() => void fetchOverview(token)} />
        )}
        {tab === "bulk" && <AdminBulkImportPanel token={token} />}
        {tab === "audit" && <AdminAuditPanel token={token} />}
        {tab === "sessions" && actor?.role === "owner" && (
          <AdminSessionsPanel token={token} onSelfRevoked={handleLogout} />
        )}
        {tab === "accounts" && actor?.role === "owner" && (
          <AdminAccountsPanel token={token} currentEmail={actor.email} />
        )}
      </div>

      {(tab === "themes" || tab === "ads") && (
        <div className="admin-save-bar">
          <div>
            {saveMessage ? (
              <span
                className="admin-save-msg"
                style={{
                  color: saveMessage.kind === "ok" ? "var(--success)" : "var(--danger)",
                }}
              >
                {saveMessage.text}
              </span>
            ) : (
              <span className="admin-save-msg">
                {dirty ? "عندك تغييرات غير محفوظة." : "كل الإعدادات محفوظة."}
              </span>
            )}
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleDiscard}
              disabled={!dirty || saveBusy}
            >
              تراجع
            </button>
            <button
              type="button"
              id="admin-save-settings-btn"
              className="btn btn-primary btn-sm"
              onClick={() => void handleSave()}
              disabled={!dirty || saveBusy}
            >
              <Save size={17} />
              {saveBusy ? "جاري الحفظ..." : "حفظ التغييرات"}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

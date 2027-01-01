"use client";

import { Check } from "lucide-react";
import { THEMES, type PaletteId } from "@/lib/themes";
import type { AdsSettings, SiteSettings } from "@/lib/site-settings";

interface ThemePanelProps {
  settings: SiteSettings;
  onChange: (next: SiteSettings) => void;
}

export function AdminThemesPanel({ settings, onChange }: ThemePanelProps) {
  return (
    <section className="admin-panel" aria-label="إعدادات الثيم">
      <h2 className="admin-panel-title">ثيم الموقع</h2>
      <p className="admin-note">
        اختر الثيم الأساسي لكل الزوار. التغيير يُطبَّق على الوضعين الفاتح والداكن، وتقدر تجرّبه هنا قبل
        الحفظ.
      </p>

      <div className="theme-grid">
        {THEMES.map((theme) => {
          const selected = settings.theme === theme.id;
          return (
            <button
              key={theme.id}
              type="button"
              id={`theme-option-${theme.id}`}
              className={`theme-option ${selected ? "selected" : ""}`}
              aria-pressed={selected}
              onClick={() => onChange({ ...settings, theme: theme.id as PaletteId })}
            >
              <span className="theme-swatch" aria-hidden="true">
                <span style={{ background: theme.lightColor }} />
                <span style={{ background: theme.darkColor }} />
              </span>
              <span className="theme-meta">
                <strong>{theme.name}</strong>
                <small>{theme.description}</small>
              </span>
              {selected && (
                <span className="theme-check" aria-label="مختار">
                  <Check size={16} />
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="theme-preview-card">
        <strong>معاينة سريعة</strong>
        <div className="btn-row" style={{ marginTop: 8 }}>
          <button type="button" className="btn btn-primary btn-sm">
            زر رئيسي
          </button>
          <button type="button" className="btn btn-accent btn-sm">
            زر مميز
          </button>
          <span className="stat-chip coins">عملة</span>
        </div>
      </div>
    </section>
  );
}

interface AdsPanelProps {
  settings: SiteSettings;
  onChange: (next: SiteSettings) => void;
}

function updateAds(settings: SiteSettings, patch: Partial<AdsSettings>): SiteSettings {
  return { ...settings, ads: { ...settings.ads, ...patch } };
}

export function AdminAdsPanel({ settings, onChange }: AdsPanelProps) {
  const { ads } = settings;
  const urlInvalid = ads.slotUrl.trim() !== "" && !/^https?:\/\/[^\s]+$/i.test(ads.slotUrl.trim());

  return (
    <section className="admin-panel" aria-label="إعدادات الإعلانات">
      <h2 className="admin-panel-title">الإعلانات</h2>
      <p className="admin-note">
        تحكم كامل في الإعلانات من مكان واحد: تشغيل أو إيقاف الإعلانات المكافئة في المتجر، تحديد عددها
        اليومي ومدة عرضها، وإظهار أو إخفاء المساحة الإعلانية في شاشة النتيجة.
      </p>

      <div className="settings-group" style={{ marginTop: 14 }}>
        <div className="setting-row">
          <div className="setting-row-inline">
            <div>
              <strong>الإعلانات المكافئة في المتجر</strong>
              <small>مشاهدة إعلان تمنح اللاعب مساعدة مجانية إضافية</small>
            </div>
            <button
              type="button"
              id="ads-rewarded-toggle"
              className={`toggle-switch ${ads.rewardedEnabled ? "on" : ""}`}
              role="switch"
              aria-checked={ads.rewardedEnabled}
              aria-label="تبديل الإعلانات المكافئة"
              onClick={() => onChange(updateAds(settings, { rewardedEnabled: !ads.rewardedEnabled }))}
            >
              <span className="toggle-knob" />
            </button>
          </div>
        </div>

        <div className="setting-row">
          <strong>الحد اليومي للإعلانات المكافئة</strong>
          <small>عدد المرات التي يقدر اللاعب يشاهد فيها إعلاناً في اليوم</small>
          <div className="segmented" style={{ marginTop: 8 }}>
            {[0, 1, 2, 3, 5, 8, 10].map((value) => (
              <button
                key={value}
                type="button"
                className={`seg-btn ${ads.perDay === value ? "active" : ""}`}
                onClick={() => onChange(updateAds(settings, { perDay: value }))}
              >
                {value === 0 ? "إيقاف" : value}
              </button>
            ))}
          </div>
        </div>

        <div className="setting-row">
          <strong>مدة عرض الإعلان (ثانية)</strong>
          <small>من 3 إلى 30 ثانية قبل صرف المكافأة</small>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8 }}>
            <input
              id="ads-duration-input"
              type="range"
              min={3}
              max={30}
              step={1}
              value={ads.durationSeconds}
              onChange={(e) =>
                onChange(updateAds(settings, { durationSeconds: Number(e.target.value) }))
              }
              style={{ flex: 1 }}
            />
            <span className="stat-chip">{ads.durationSeconds} ث</span>
          </div>
        </div>

        <div className="setting-row">
          <div className="setting-row-inline">
            <div>
              <strong>المساحة الإعلانية في شاشة النتيجة</strong>
              <small>مساحة آمنة ومناسبة لكل الأعمار تظهر بعد انتهاء الجولة</small>
            </div>
            <button
              type="button"
              id="ads-slot-toggle"
              className={`toggle-switch ${ads.slotEnabled ? "on" : ""}`}
              role="switch"
              aria-checked={ads.slotEnabled}
              aria-label="تبديل المساحة الإعلانية"
              onClick={() => onChange(updateAds(settings, { slotEnabled: !ads.slotEnabled }))}
            >
              <span className="toggle-knob" />
            </button>
          </div>
        </div>

        {ads.slotEnabled && (
          <>
            <div className="setting-row">
              <strong>نص المساحة الإعلانية</strong>
              <input
                id="ads-slot-text-input"
                className="form-input"
                style={{ marginTop: 8 }}
                maxLength={140}
                value={ads.slotText}
                onChange={(e) => onChange(updateAds(settings, { slotText: e.target.value }))}
                placeholder="مثال: تابعنا لمزيد من الأسئلة الجديدة"
              />
            </div>
            <div className="setting-row">
              <strong>رابط المساحة الإعلانية (اختياري)</strong>
              <input
                id="ads-slot-url-input"
                className="form-input"
                style={{ marginTop: 8 }}
                value={ads.slotUrl}
                onChange={(e) => onChange(updateAds(settings, { slotUrl: e.target.value }))}
                placeholder="https://example.com"
                dir="ltr"
              />
              {urlInvalid && (
                <small style={{ color: "var(--danger)" }}>
                  الرابط يجب أن يبدأ بـ http:// أو https://
                </small>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

"use client";

import { useEffect, useState } from "react";
import { RotateCcw, Star, Volume2, X } from "lucide-react";
import {
  isNaturalVoice,
  listRankedArabicVoices,
  speakSegments,
  stopSpeaking,
} from "@/lib/tts";
import type { ThemePreference, TtsRate, TtsReadMode, UserSettings } from "@/lib/types";

interface SettingsModalProps {
  open: boolean;
  settings: UserSettings;
  onClose: () => void;
  onUpdate: (patch: Partial<UserSettings>) => void;
  onResetProgress: () => void;
}

export function SettingsModal({
  open,
  settings,
  onClose,
  onUpdate,
  onResetProgress,
}: SettingsModalProps) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleClose = () => {
    setConfirmReset(false);
    stopSpeaking();
    onClose();
  };

  useEffect(() => {
    if (!open) {
      stopSpeaking();
      return;
    }

    const load = () => setVoices(listRankedArabicVoices());
    queueMicrotask(load);

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.addEventListener("voiceschanged", load);
      return () => window.speechSynthesis.removeEventListener("voiceschanged", load);
    }
  }, [open]);

  if (!open) return null;

  const activeVoice =
    voices.find((v) => v.name === settings.ttsVoiceName) ?? voices[0] ?? null;
  const activeIsNatural = activeVoice ? isNaturalVoice(activeVoice) : false;

  const previewVoice = () => {
    speakSegments(["مرحباً بك في تحدي! هذا اختبار سريع لصوت قراءة الأسئلة."], {
      voiceName: settings.ttsVoiceName,
      rate: settings.ttsRate,
    });
  };

  return (
    <div
      className="modal-overlay center-desktop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="bottom-sheet">
        <div className="sheet-handle" aria-hidden="true" />
        <div className="sheet-header">
          <h2 id="settings-title">الإعدادات</h2>
          <button
            type="button"
            className="icon-btn"
            onClick={handleClose}
            aria-label="إغلاق الإعدادات"
          >
            <X size={20} />
          </button>
        </div>

        <div className="settings-group">
          <div className="setting-row">
            <div className="setting-row-inline">
              <div>
                <strong>المؤثرات الصوتية</strong>
                <small>نغمات النجاح والتنبيه الهادئ والعداد</small>
              </div>
              <button
                type="button"
                id="setting-sound-toggle"
                className={`toggle-switch ${settings.soundEnabled ? "on" : ""}`}
                role="switch"
                aria-checked={settings.soundEnabled}
                aria-label="تبديل المؤثرات الصوتية"
                onClick={() => onUpdate({ soundEnabled: !settings.soundEnabled })}
              >
                <span className="toggle-knob" />
              </button>
            </div>
          </div>

          <div className="setting-row">
            <strong>المظهر</strong>
            <div className="segmented">
              {(
                [
                  { id: "auto", label: "تلقائي" },
                  { id: "light", label: "فاتح" },
                  { id: "dark", label: "داكن" },
                ] as Array<{ id: ThemePreference; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`seg-btn ${settings.theme === opt.id ? "active" : ""}`}
                  onClick={() => onUpdate({ theme: opt.id })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="setting-row">
            <div className="setting-row-inline">
              <div>
                <strong>خط أكبر للقراءة المريحة</strong>
                <small>يكبّر النصوص والأزرار في جميع الشاشات</small>
              </div>
              <button
                type="button"
                id="setting-largetext-toggle"
                className={`toggle-switch ${settings.largeText ? "on" : ""}`}
                role="switch"
                aria-checked={settings.largeText}
                aria-label="تبديل الخط الكبير"
                onClick={() => onUpdate({ largeText: !settings.largeText })}
              >
                <span className="toggle-knob" />
              </button>
            </div>
          </div>

          {/* All TTS Voice Settings Live Exclusively Here */}
          <div className="setting-row">
            <div className="setting-row-inline">
              <div>
                <strong>قراءة الأسئلة بصوت عالٍ</strong>
                <small>عند تفعيلها يظهر زر القراءة داخل اللعب ويبدأ العداد بعد انتهاء النطق</small>
              </div>
              <button
                type="button"
                id="setting-tts-toggle"
                className={`toggle-switch ${settings.ttsEnabled ? "on" : ""}`}
                role="switch"
                aria-checked={settings.ttsEnabled}
                aria-label="تبديل قراءة الأسئلة بصوت عال"
                onClick={() => onUpdate({ ttsEnabled: !settings.ttsEnabled })}
              >
                <span className="toggle-knob" />
              </button>
            </div>

            {settings.ttsEnabled && (
              <>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <select
                    id="setting-tts-voice"
                    className="form-select"
                    value={settings.ttsVoiceName}
                    onChange={(e) => onUpdate({ ttsVoiceName: e.target.value })}
                    aria-label="اختيار الصوت العربي"
                  >
                    {voices.length === 0 ? (
                      <option value="">لا يوجد صوت عربي مثبّت على الجهاز</option>
                    ) : (
                      <>
                        <option value="">تلقائي (أفضل صوت متاح)</option>
                        {voices.map((v) => (
                          <option key={v.name} value={v.name}>
                            {isNaturalVoice(v) ? "★ " : ""}
                            {v.name} ({v.lang})
                          </option>
                        ))}
                      </>
                    )}
                  </select>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={previewVoice}
                    style={{ whiteSpace: "nowrap" }}
                  >
                    <Volume2 size={16} aria-hidden="true" />
                    جرّب
                  </button>
                </div>

                <small style={{ display: "flex", alignItems: "center", gap: 5 }}>
                  <Star size={14} color="var(--warning)" aria-hidden="true" />
                  {activeIsNatural
                    ? "الصوت الحالي طبيعي ومحسّن."
                    : "لصوت طبيعي أكثر: على الكمبيوتر استخدم متصفح Edge، وعلى أندرويد نزّل صوت Google العربي، وعلى آيفون اختر جودة Enhanced."}
                </small>

                <div>
                  <span className="option-row-label">سرعة القراءة</span>
                  <div className="segmented">
                    {(
                      [
                        { id: "slow", label: "هادئ" },
                        { id: "normal", label: "عادي" },
                        { id: "fast", label: "سريع" },
                      ] as Array<{ id: TtsRate; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`seg-btn ${settings.ttsRate === opt.id ? "active" : ""}`}
                        onClick={() => onUpdate({ ttsRate: opt.id })}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="option-row-label">ماذا يُقرأ بصوت عالٍ؟</span>
                  <div className="segmented">
                    {(
                      [
                        { id: "question", label: "السؤال فقط" },
                        { id: "questionAndOptions", label: "مع الاختيارات" },
                      ] as Array<{ id: TtsReadMode; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`seg-btn ${settings.ttsReadMode === opt.id ? "active" : ""}`}
                        onClick={() => onUpdate({ ttsReadMode: opt.id })}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="setting-row">
            <div className="setting-row-inline">
              <div>
                <strong>مسح التقدم المحلي</strong>
                <small>إعادة ضبط النقاط والعملات والشارات على هذا الجهاز</small>
              </div>
              {confirmReset ? (
                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => {
                      onResetProgress();
                      setConfirmReset(false);
                      onClose();
                    }}
                  >
                    تأكيد المسح
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setConfirmReset(false)}
                  >
                    إلغاء
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  id="setting-reset-btn"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setConfirmReset(true)}
                >
                  <RotateCcw size={16} aria-hidden="true" />
                  مسح
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

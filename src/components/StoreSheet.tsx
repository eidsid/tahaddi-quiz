"use client";

import { useEffect, useState } from "react";
import {
  Clock,
  Coins,
  Lightbulb,
  Lock,
  PlayCircle,
  Repeat2,
  Scissors,
  SkipForward,
  X,
} from "lucide-react";
import { LIFELINES } from "@/lib/economy";
import { getAdsConfig, isRewardedAdEnabled } from "@/lib/ads";
import { AdBanner } from "@/components/AdBanner";
import type { GameMode, LifelineId, UserProgress } from "@/lib/types";

interface StoreSheetProps {
  open: boolean;
  mode: GameMode;
  progress: UserProgress;
  highlightLifeline?: LifelineId | null;
  adsEnabled: boolean;
  adsPerDay: number;
  adDurationSeconds: number;
  onClose: () => void;
  onBuy: (id: LifelineId) => void;
  onWatchAdReward: (id: LifelineId) => void;
}

function LifelineIcon({ id }: { id: LifelineId }) {
  switch (id) {
    case "fifty":
      return <Scissors size={20} />;
    case "extraTime":
      return <Clock size={20} />;
    case "hint":
      return <Lightbulb size={20} />;
    case "skip":
      return <SkipForward size={20} />;
    case "secondChance":
      return <Repeat2 size={20} />;
  }
}

export function StoreSheet({
  open,
  mode,
  progress,
  highlightLifeline,
  adsEnabled,
  adsPerDay,
  adDurationSeconds,
  onClose,
  onBuy,
  onWatchAdReward,
}: StoreSheetProps) {
  const [adCountdown, setAdCountdown] = useState<number | null>(null);
  const [adTarget, setAdTarget] = useState<LifelineId>("fifty");

  const handleClose = () => {
    setAdCountdown(null);
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && adCountdown === null) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, adCountdown, onClose]);

  useEffect(() => {
    if (!open || adCountdown === null) return;
    const t = setTimeout(() => {
      if (adCountdown <= 1) {
        setAdCountdown(null);
        onWatchAdReward(adTarget);
      } else {
        setAdCountdown(adCountdown - 1);
      }
    }, 1000);
    return () => clearTimeout(t);
  }, [open, adCountdown, adTarget, onWatchAdReward]);

  if (!open) return null;

  const isLocked = mode === "challenge";
  const remainingAds = Math.max(
    0,
    (adsEnabled ? adsPerDay : 0) - progress.adsWatchedToday
  );
  const rewardTarget: LifelineId = highlightLifeline ?? "fifty";

  return (
    <div
      className="modal-overlay center-desktop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="store-sheet-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && adCountdown === null) handleClose();
      }}
    >
      <div className="bottom-sheet">
        <div className="sheet-handle" aria-hidden="true" />
        <div className="sheet-header">
          <h2 id="store-sheet-title">متجر المساعدات</h2>
          <button
            type="button"
            className="icon-btn"
            onClick={handleClose}
            disabled={adCountdown !== null}
            aria-label="إغلاق المتجر"
          >
            <X size={20} />
          </button>
        </div>

        <div className="store-balance-bar">
          <div>
            <span style={{ display: "block", fontSize: "0.78rem", color: "var(--text-muted)", fontWeight: 700 }}>
              رصيدك الحالي
            </span>
            <strong>
              <Coins size={20} aria-hidden="true" />
              {progress.coins} عملة
            </strong>
          </div>
          <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--text-muted)" }}>
            تتجدد يومياً: +1 مجانية
          </span>
        </div>

        {isLocked ? (
          <div className="setting-row" style={{ alignItems: "center", textAlign: "center", padding: "28px 18px" }}>
            <Lock size={30} color="var(--warning)" aria-hidden="true" />
            <strong>المتجر مقفول في وضع التحدي</strong>
            <small>
              لضمان تكافؤ الفرص بين اللاعبين، كل مساعدة متاحة مرة واحدة فقط خلال التحدي الحالي ولا يمكن شراء أو كسب مساعدات إضافية.
            </small>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
              حسناً، فهمت
            </button>
          </div>
        ) : (
          <>
            <div className="store-grid">
              {LIFELINES.map((item) => {
                const owned = progress.lifelines[item.id] ?? 0;
                const affordable = progress.coins >= item.priceCoins;
                const highlighted = highlightLifeline === item.id;
                return (
                  <div
                    key={item.id}
                    className="store-item"
                    style={
                      highlighted
                        ? {
                            borderColor: "var(--primary)",
                            background: "var(--primary-soft)",
                          }
                        : undefined
                    }
                  >
                    <div className="store-item-icon" aria-hidden="true">
                      <LifelineIcon id={item.id} />
                    </div>
                    <div className="store-item-body">
                      <strong>
                        <span>{item.name}</span>
                        <span className="store-item-owned">لديك: {owned}</span>
                      </strong>
                      <p>{item.description}</p>
                    </div>
                    <button
                      type="button"
                      id={`store-buy-${item.id}`}
                      className="store-buy-btn"
                      disabled={!affordable || adCountdown !== null}
                      onClick={() => onBuy(item.id)}
                      aria-label={`شراء ${item.name} مقابل ${item.priceCoins} عملة`}
                    >
                      <Coins size={15} aria-hidden="true" />
                      <span>{item.priceCoins}</span>
                    </button>
                  </div>
                );
              })}
            </div>

            {adsEnabled && (
              <div className="store-ad-card">
                <div>
                  <strong style={{ fontSize: "0.92rem", display: "flex", alignItems: "center", gap: 6 }}>
                    <PlayCircle size={18} color="var(--primary)" aria-hidden="true" />
                    مساعدة مجانية بإعلان
                  </strong>
                  <small>
                    {adCountdown !== null
                      ? `جاري عرض الإعلان... ${adCountdown} ث`
                      : remainingAds > 0
                        ? `متاح ${remainingAds} مرات اليوم — يضيف +1 فوراً`
                        : "وصلت للحد اليومي للإعلانات المجانية"}
                  </small>
                </div>
                <button
                  type="button"
                  id="store-watch-ad-btn"
                  className="btn btn-accent btn-sm"
                  disabled={remainingAds <= 0 || adCountdown !== null}
                  onClick={() => {
                    setAdTarget(rewardTarget);
                    setAdCountdown(adDurationSeconds);
                  }}
                >
                  {adCountdown !== null ? `${adCountdown}ث` : "شاهد"}
                </button>
              </div>
            )}
            {adsEnabled && adCountdown !== null && isRewardedAdEnabled() && (
              <AdBanner
                slotId={getAdsConfig().rewardedSlotId}
                format="rectangle"
                ariaLabel="إعلان المكافأة"
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}

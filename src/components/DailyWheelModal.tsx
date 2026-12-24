"use client";

import { useState } from "react";
import { Coins, X } from "lucide-react";
import { WHEEL_REWARDS } from "@/lib/economy";

interface DailyWheelModalProps {
  open: boolean;
  alreadySpunToday: boolean;
  onClose: () => void;
  onWin: (amount: number) => void;
}

const SLICE_COLORS = [
  "#0ea5a8",
  "#f59e0b",
  "#0284c7",
  "#16a34a",
  "#0d9488",
  "#d97706",
  "#2563eb",
  "#ea580c",
];

export function DailyWheelModal({
  open,
  alreadySpunToday,
  onClose,
  onWin,
}: DailyWheelModalProps) {
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [won, setWon] = useState<number | null>(null);

  if (!open) return null;

  const sliceAngle = 360 / WHEEL_REWARDS.length;
  const gradientStops = WHEEL_REWARDS.map((_, idx) => {
    const start = idx * sliceAngle;
    const end = start + sliceAngle;
    return `${SLICE_COLORS[idx % SLICE_COLORS.length]} ${start}deg ${end}deg`;
  }).join(", ");

  const spin = () => {
    if (spinning || alreadySpunToday) return;
    const winIdx = Math.floor(Math.random() * WHEEL_REWARDS.length);
    const amount = WHEEL_REWARDS[winIdx];
    const targetSliceCenter = winIdx * sliceAngle + sliceAngle / 2;
    const fullSpins = 5 * 360;
    const finalDeg = rotation + fullSpins + (360 - targetSliceCenter);

    setSpinning(true);
    setRotation(finalDeg);

    setTimeout(() => {
      setSpinning(false);
      setWon(amount);
      onWin(amount);
    }, 3250);
  };

  return (
    <div
      className="modal-overlay center-desktop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wheel-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !spinning) onClose();
      }}
    >
      <div className="bottom-sheet">
        <div className="sheet-handle" aria-hidden="true" />
        <div className="sheet-header">
          <h2 id="wheel-title">عجلة الحظ اليومية</h2>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            disabled={spinning}
            aria-label="إغلاق عجلة الحظ"
          >
            <X size={20} />
          </button>
        </div>

        <div className="wheel-stage">
          <div className="wheel-pointer" aria-hidden="true" />
          <div
            className="wheel-disc"
            style={{
              background: `conic-gradient(${gradientStops})`,
              transform: `rotate(${rotation}deg)`,
              position: "relative",
            }}
          >
            {WHEEL_REWARDS.map((val, idx) => {
              const angle = idx * sliceAngle + sliceAngle / 2;
              return (
                <span
                  key={val}
                  style={{
                    position: "absolute",
                    top: "50%",
                    left: "50%",
                    color: "#ffffff",
                    fontWeight: 800,
                    fontSize: "0.95rem",
                    transform: `translate(-50%, -50%) rotate(${angle}deg) translateY(-76px)`,
                    textShadow: "0 1px 3px rgba(0,0,0,0.45)",
                  }}
                >
                  {val}
                </span>
              );
            })}
          </div>

          {won !== null ? (
            <div className="stat-chip coins" style={{ height: 46, fontSize: "1.05rem", padding: "0 18px" }}>
              <Coins size={20} aria-hidden="true" />
              <span>مبروك! كسبت {won} عملة</span>
            </div>
          ) : alreadySpunToday ? (
            <p style={{ margin: 0, color: "var(--text-muted)", fontWeight: 700, textAlign: "center" }}>
              استخدمت لفتك المجانية اليوم — ارجع بكرة لمكافأة جديدة!
            </p>
          ) : (
            <p style={{ margin: 0, color: "var(--text-muted)", textAlign: "center" }}>
              لفة واحدة مجانية كل يوم تمنحك من 5 إلى 50 عملة.
            </p>
          )}

          <button
            type="button"
            id="wheel-spin-btn"
            className="btn btn-primary btn-full"
            disabled={spinning || alreadySpunToday}
            onClick={spin}
          >
            {spinning ? "جاري الدوران..." : alreadySpunToday ? "تمت اللفة اليوم" : "لف العجلة الآن"}
          </button>
        </div>
      </div>
    </div>
  );
}

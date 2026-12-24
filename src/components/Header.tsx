"use client";

import Image from "next/image";
import Link from "next/link";
import { Coins, Flame, Moon, Settings, Sun } from "lucide-react";

interface HeaderProps {
  coins: number;
  streak: number;
  resolvedTheme: "light" | "dark";
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  onOpenStore?: () => void;
  showStats?: boolean;
}

export function Header({
  coins,
  streak,
  resolvedTheme,
  onToggleTheme,
  onOpenSettings,
  onOpenStore,
  showStats = true,
}: HeaderProps) {
  return (
    <header className="site-header">
      <div className="header-inner">
        <Link href="/" className="brand-link" aria-label="العودة إلى الرئيسية - تحدي">
          <Image
            src="/icons/icon-512.jpg"
            alt="شعار تحدي"
            width={38}
            height={38}
            className="brand-icon"
            priority
          />
          <span>
            <span className="brand-name">تحدي</span>
            <span className="brand-sub">اختبر معلوماتك</span>
          </span>
        </Link>

        <div className="header-actions">
          {showStats && (
            <>
              <button
                type="button"
                id="header-coins-btn"
                className="stat-chip coins"
                onClick={onOpenStore}
                title="رصيد العملات — افتح المتجر"
                aria-label={`رصيدك ${coins} عملة، اضغط لفتح المتجر`}
              >
                <Coins size={16} aria-hidden="true" />
                <span>{coins}</span>
              </button>
              <span
                className="stat-chip streak"
                title="سلسلة الأيام المتتالية"
                aria-label={`سلسلة ${streak} أيام`}
              >
                <Flame size={16} aria-hidden="true" />
                <span>{streak}</span>
              </span>
            </>
          )}

          <button
            type="button"
            id="header-theme-btn"
            className="icon-btn"
            onClick={onToggleTheme}
            aria-label={resolvedTheme === "dark" ? "التبديل للوضع الفاتح" : "التبديل للوضع الداكن"}
            title={resolvedTheme === "dark" ? "الوضع الفاتح" : "الوضع الداكن"}
          >
            {resolvedTheme === "dark" ? <Sun size={19} /> : <Moon size={19} />}
          </button>

          <button
            type="button"
            id="header-settings-btn"
            className="icon-btn"
            onClick={onOpenSettings}
            aria-label="الإعدادات"
            title="الإعدادات"
          >
            <Settings size={19} />
          </button>
        </div>
      </div>
    </header>
  );
}

"use client";

import { Download, Share2, Swords } from "lucide-react";

interface ShareCardProps {
  scorePct: number;
  correctCount: number;
  totalCount: number;
  categoryLabel: string;
  challengeUrl: string;
  onNotify: (message: string) => void;
}

export function ShareCard({
  scorePct,
  correctCount,
  totalCount,
  categoryLabel,
  challengeUrl,
  onNotify,
}: ShareCardProps) {
  const shareSummary = `حصلت على ${scorePct}% (${correctCount} من ${totalCount}) في «${categoryLabel}» على منصة تحدي! تقدر تتحداني وتجيب درجة أعلى؟`;

  const copyChallenge = async () => {
    try {
      await navigator.clipboard.writeText(`${shareSummary}\n${challengeUrl}`);
      onNotify("تم نسخ رابط التحدي! ابعته لصاحبك.");
    } catch {
      onNotify("تعذر النسخ التلقائي — انسخ الرابط من شريط العنوان.");
    }
  };

  const nativeShare = async () => {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: "تحدي — اختبر معلوماتك",
          text: shareSummary,
          url: challengeUrl,
        });
        return;
      } catch {
        // User cancelled or share failed; fallback to clipboard
      }
    }
    await copyChallenge();
  };

  const downloadScoreImage = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1080;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 1080, 1080);
    grad.addColorStop(0, "#0b8f94");
    grad.addColorStop(1, "#0284c7");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1080);

    // Subtle card
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    ctx.beginPath();
    ctx.roundRect(100, 120, 880, 840, 48);
    ctx.fill();

    ctx.direction = "rtl";
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffffff";

    ctx.font = "800 72px Cairo, sans-serif";
    ctx.fillText("تحدي — اختبر معلوماتك", 540, 260);

    ctx.font = "700 44px Cairo, sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.fillText(categoryLabel, 540, 355);

    ctx.font = "800 180px Cairo, sans-serif";
    ctx.fillStyle = "#fbbf24";
    ctx.fillText(`${scorePct}%`, 540, 580);

    ctx.font = "700 50px Cairo, sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(`${correctCount} إجابة صحيحة من ${totalCount}`, 540, 700);

    ctx.font = "600 38px Cairo, sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.88)";
    ctx.fillText("هل تستطيع تحقيق نتيجة أفضل؟", 540, 825);

    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `tahaddi-score-${scorePct}.png`;
    a.click();
    onNotify("تم تحميل بطاقة النتيجة كصورة!");
  };

  return (
    <div className="btn-row" style={{ marginTop: 14 }}>
      <button type="button" className="btn btn-accent" onClick={copyChallenge} style={{ flex: 1 }}>
        <Swords size={19} aria-hidden="true" />
        تحدَّ صديقك
      </button>
      <button type="button" className="btn btn-secondary" onClick={nativeShare}>
        <Share2 size={18} aria-hidden="true" />
        مشاركة
      </button>
      <button type="button" className="btn btn-secondary" onClick={downloadScoreImage} aria-label="تحميل صورة النتيجة">
        <Download size={18} aria-hidden="true" />
        بطاقة
      </button>
    </div>
  );
}

"use client";

import { ArrowLeft, CheckCircle2, Coins, Flag, XCircle } from "lucide-react";
import { COINS_PER_CORRECT } from "@/lib/economy";

interface ResultSheetProps {
  visible: boolean;
  isCorrect: boolean;
  timedOut: boolean;
  correctAnswer: string;
  explanation: string;
  isLast: boolean;
  onNext: () => void;
  onReport: () => void;
}

export function ResultSheet({
  visible,
  isCorrect,
  timedOut,
  correctAnswer,
  explanation,
  isLast,
  onNext,
  onReport,
}: ResultSheetProps) {
  if (!visible) return null;

  return (
    <div className="result-sheet-backdrop" role="status" aria-live="polite">
      <div className={`result-sheet ${isCorrect ? "correct" : "wrong"}`}>
        <div className="result-sheet-header">
          <div className="result-sheet-title">
            {isCorrect ? (
              <>
                <CheckCircle2 size={24} aria-hidden="true" />
                <span>إجابة صحيحة! أحسنت</span>
              </>
            ) : (
              <>
                <XCircle size={24} aria-hidden="true" />
                <span>{timedOut ? "انتهى الوقت!" : "إجابة غير صحيحة"}</span>
              </>
            )}
          </div>

          {isCorrect ? (
            <span className="stat-chip coins">
              <Coins size={15} aria-hidden="true" />
              +{COINS_PER_CORRECT}
            </span>
          ) : (
            <button
              type="button"
              className="report-link-btn"
              onClick={onReport}
              aria-label="الإبلاغ عن خطأ في هذا السؤال"
            >
              <Flag size={14} aria-hidden="true" />
              بلّغ عن خطأ
            </button>
          )}
        </div>

        <p className="result-sheet-answer">
          الإجابة الصحيحة: <span>{correctAnswer}</span>
        </p>
        <p className="result-sheet-exp">{explanation}</p>

        <div className="btn-row" style={{ alignItems: "center" }}>
          <button
            type="button"
            id="result-sheet-next-btn"
            className="btn btn-primary"
            onClick={onNext}
            style={
              isCorrect
                ? { background: "var(--success)", color: "#ffffff" }
                : { background: "var(--danger)", color: "#ffffff" }
            }
          >
            <span>{isLast ? "عرض النتيجة" : "التالي"}</span>
            <ArrowLeft size={19} aria-hidden="true" />
          </button>
          {isCorrect && (
            <button
              type="button"
              className="report-link-btn"
              onClick={onReport}
              aria-label="الإبلاغ عن خطأ في هذا السؤال"
            >
              <Flag size={14} aria-hidden="true" />
              بلّغ
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

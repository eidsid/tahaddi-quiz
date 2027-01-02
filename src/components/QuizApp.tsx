"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Atom,
  Award,
  BookOpen,
  CalendarDays,
  Check,
  Clock,
  Compass,
  Cpu,
  Crown,
  Flame,
  Gift,
  Globe,
  Heart,
  Home,
  Landmark,
  Lightbulb,
  MoonStar,
  PawPrint,
  Play,
  Repeat2,
  RotateCcw,
  Scissors,
  ShieldCheck,
  SkipForward,
  Sparkles,
  Star,
  Swords,
  Trophy,
  Volume2,
  X,
  Brain,
} from "lucide-react";
import {
  decodeChallengeToken,
  encodeChallengeToken,
  getCategoryCounts,
  getDailyQuestion,
  getQuestionsByIds,
  selectRoundQuestions,
} from "@/data/helpers";
import { QUESTIONS } from "@/data/questions";
import { AdBanner } from "@/components/AdBanner";
import { isResultBannerEnabled } from "@/lib/ads";
import { BADGES, evaluateNewBadges } from "@/lib/badges";
import { CATEGORIES, CATEGORY_MAP } from "@/lib/categories";
import {
  applyDailyRenewals,
  buildSmartHint,
  canStartDailyQuestion,
  coinsForCorrect,
  computeNextStreak,
  createChallengeLifelines,
  getLevelInfo,
  getTodayKey,
  grantAdReward,
  LIFELINES,
  purchaseLifeline,
  XP_PER_CORRECT,
} from "@/lib/economy";
import {
  playCoin,
  playResultFanfare,
  playSuccess,
  playTick,
  playWrong,
  triggerHaptic,
} from "@/lib/sound";
import {
  createDefaultProgress,
  loadProgress,
  resetProgress,
  saveProgress,
} from "@/lib/storage";
import { splitTtsSegments, speakSegments, stopSpeaking } from "@/lib/tts";
import type {
  CategoryId,
  Difficulty,
  GameMode,
  LifelineId,
  Question,
  RoundAnswerRecord,
  UserProgress,
  UserSettings,
} from "@/lib/types";
import { DailyWheelModal } from "./DailyWheelModal";
import { Header } from "./Header";
import { ReportModal } from "./ReportModal";
import { ResultSheet } from "./ResultSheet";
import { SettingsModal } from "./SettingsModal";
import { ShareCard } from "./ShareCard";
import { useSiteSettings } from "./SiteSettingsProvider";
import { StoreSheet } from "./StoreSheet";

type Screen = "home" | "play" | "result" | "badges";

const ARABIC_LETTERS = ["أ", "ب", "ج", "د"] as const;
const DEFAULT_ROUND_TIMER = 10;

function getElapsedSince(startMs: number): number {
  return Math.max(0, Date.now() - startMs);
}

function CategoryGlyph({ name, size = 20 }: { name: string; size?: number }) {
  switch (name) {
    case "Compass":
      return <Compass size={size} />;
    case "Globe":
      return <Globe size={size} />;
    case "Atom":
      return <Atom size={size} />;
    case "Landmark":
      return <Landmark size={size} />;
    case "PawPrint":
      return <PawPrint size={size} />;
    case "Trophy":
      return <Trophy size={size} />;
    case "BookOpen":
      return <BookOpen size={size} />;
    case "MoonStar":
      return <MoonStar size={size} />;
    case "Cpu":
      return <Cpu size={size} />;
    default:
      return <Sparkles size={size} />;
  }
}

function BadgeGlyph({ name, size = 22 }: { name: string; size?: number }) {
  switch (name) {
    case "Flame":
      return <Flame size={size} />;
    case "Award":
      return <Award size={size} />;
    case "Crown":
      return <Crown size={size} />;
    case "Star":
      return <Star size={size} />;
    case "Brain":
      return <Brain size={size} />;
    default:
      return <Sparkles size={size} />;
  }
}

function LifelineGlyph({ id, size = 18 }: { id: LifelineId; size?: number }) {
  switch (id) {
    case "fifty":
      return <Scissors size={size} />;
    case "extraTime":
      return <Clock size={size} />;
    case "hint":
      return <Lightbulb size={size} />;
    case "skip":
      return <SkipForward size={size} />;
    case "secondChance":
      return <Repeat2 size={size} />;
  }
}

export function QuizApp() {
  const siteSettings = useSiteSettings();
  const adsSettings = siteSettings.ads;
  const [mounted, setMounted] = useState(false);
  const [progress, setProgress] = useState<UserProgress>(() => createDefaultProgress());
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">("light");
  const [screen, setScreen] = useState<Screen>("home");

  // Home selection state
  const [selectedCategory, setSelectedCategory] = useState<CategoryId | "all">("all");
  const [selectedDifficulty, setSelectedDifficulty] = useState<Difficulty | "mixed">("mixed");
  const [selectedCount, setSelectedCount] = useState<number>(10);
  const [selectedMode, setSelectedMode] = useState<"timed" | "practice" | "survival">("timed");

  // Incoming challenge link state
  const [incomingChallenge, setIncomingChallenge] = useState<{
    title: string;
    questionIds: string[];
    creatorScorePct?: number;
  } | null>(null);

  // Active round state
  const [activeMode, setActiveMode] = useState<GameMode>("timed");
  const [roundQuestions, setRoundQuestions] = useState<Question[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [records, setRecords] = useState<RoundAnswerRecord[]>([]);
  const [lives, setLives] = useState(3);
  const [challengeLifelines, setChallengeLifelines] = useState<Record<LifelineId, number>>(
    createChallengeLifelines
  );

  // Per-question state
  const [timeTotal, setTimeTotal] = useState(DEFAULT_ROUND_TIMER);
  const [timeLeft, setTimeLeft] = useState(DEFAULT_ROUND_TIMER);
  const [isReading, setIsReading] = useState(false);
  const [answered, setAnswered] = useState(false);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [eliminated, setEliminated] = useState<number[]>([]);
  const [activeHint, setActiveHint] = useState<string | null>(null);
  const [secondChanceArmed, setSecondChanceArmed] = useState(false);
  const [secondChanceUsedIdx, setSecondChanceUsedIdx] = useState<number | null>(null);
  const [usedLifelinesThisQ, setUsedLifelinesThisQ] = useState<LifelineId[]>([]);

  // Verification / result summary
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [serverVerified, setServerVerified] = useState(false);
  const [newlyUnlockedBadges, setNewlyUnlockedBadges] = useState<string[]>([]);
  const [roundCoinsEarned, setRoundCoinsEarned] = useState(0);
  const [roundXpEarned, setRoundXpEarned] = useState(0);
  const [leveledUp, setLeveledUp] = useState(false);

  // Modals & UI feedback
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [storeOpen, setStoreOpen] = useState(false);
  const [storeHighlight, setStoreHighlight] = useState<LifelineId | null>(null);
  const [wheelOpen, setWheelOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<Question | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const cancelSpeechRef = useRef<(() => void) | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const questionStartedAtRef = useRef<number>(0);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2800);
  }, []);

  const persist = useCallback((updater: (prev: UserProgress) => UserProgress) => {
    setProgress((prev) => {
      const next = applyDailyRenewals(updater(prev));
      saveProgress(next);
      return next;
    });
  }, []);

  const stopActiveSpeech = useCallback(() => {
    if (cancelSpeechRef.current) {
      cancelSpeechRef.current();
      cancelSpeechRef.current = null;
    } else {
      stopSpeaking();
    }
    setIsReading(false);
  }, []);

  // Bootstrap client progress, theme, service worker, and optional challenge link
  useEffect(() => {
    queueMicrotask(() => {
      const loaded = loadProgress();
      setProgress(loaded);
      setMounted(true);

      const params = new URLSearchParams(window.location.search);
      const challengeParam = params.get("challenge");
      if (challengeParam) {
        const decoded = decodeChallengeToken(challengeParam);
        if (decoded) setIncomingChallenge(decoded);
      }
    });

    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    return () => {
      stopSpeaking();
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Apply theme & large text preference to <html>
  useEffect(() => {
    if (!mounted) return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const pref = progress.settings.theme;
      const resolved = pref === "auto" ? (media.matches ? "dark" : "light") : pref;
      setResolvedTheme(resolved);
      document.documentElement.setAttribute("data-theme", resolved);
      if (progress.settings.largeText) {
        document.documentElement.setAttribute("data-large-text", "true");
      } else {
        document.documentElement.removeAttribute("data-large-text");
      }
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [mounted, progress.settings.theme, progress.settings.largeText]);

  const categoryCounts = useMemo(() => getCategoryCounts(), []);
  const todayKey = getTodayKey();
  const dailyDoneToday = progress.dailyQuestionDate === todayKey;
  const wheelSpunToday = progress.lastWheelSpinDate === todayKey;
  const levelInfo = getLevelInfo(progress.xp);
  const currentQuestion = roundQuestions[currentIndex] ?? null;

  const isTimedMode =
    activeMode === "timed" ||
    activeMode === "survival" ||
    activeMode === "challenge" ||
    activeMode === "daily";

  // Start speaking current question when TTS is enabled — countdown waits until speech completes!
  const speakQuestionNow = useCallback(
    (q: Question, pauseTimerWhileReading: boolean) => {
      stopActiveSpeech();
      if (pauseTimerWhileReading) {
        setIsReading(true);
      }
      const segments = splitTtsSegments(q.text, q.options, progress.settings.ttsReadMode);
      cancelSpeechRef.current = speakSegments(segments, {
        voiceName: progress.settings.ttsVoiceName,
        rate: progress.settings.ttsRate,
        onDone: () => {
          cancelSpeechRef.current = null;
          setIsReading(false);
        },
      });
    },
    [progress.settings.ttsRate, progress.settings.ttsReadMode, progress.settings.ttsVoiceName, stopActiveSpeech]
  );

  const prepareQuestionState = useCallback(() => {
    const baseTimer = progress.settings.timerSeconds || DEFAULT_ROUND_TIMER;
    setTimeTotal(baseTimer);
    setTimeLeft(baseTimer);
    setEliminated([]);
    setActiveHint(null);
    setSecondChanceArmed(false);
    setSecondChanceUsedIdx(null);
    setUsedLifelinesThisQ([]);
    setSelectedOption(null);
    setTimedOut(false);
    setAnswered(false);
    questionStartedAtRef.current = Date.now();
  }, [progress.settings.timerSeconds]);

  // Trigger TTS automatically when question changes if enabled in Settings
  useEffect(() => {
    if (screen !== "play" || !currentQuestion || answered) return;

    if (progress.settings.ttsEnabled) {
      queueMicrotask(() => {
        speakQuestionNow(currentQuestion, isTimedMode);
      });
    }

    return () => {
      stopActiveSpeech();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, currentIndex, currentQuestion?.id]);

  // Finish answering a question
  const commitAnswer = useCallback(
    (optIndex: number | null, isCorrect: boolean, wasTimeout: boolean, wasSkip = false) => {
      if (!currentQuestion) return;
      stopActiveSpeech();

      const elapsedMs = Math.max(0, Date.now() - questionStartedAtRef.current);
      setAnswered(true);
      setSelectedOption(optIndex);
      setTimedOut(wasTimeout);

      if (!wasSkip) {
        if (isCorrect) {
          playSuccess(progress.settings.soundEnabled);
          triggerHaptic("success");
        } else {
          playWrong(progress.settings.soundEnabled);
          triggerHaptic("error");
        }
      }

      if (activeMode === "survival" && !isCorrect && !wasSkip) {
        setLives((prev) => Math.max(0, prev - 1));
      }

      setRecords((prev) => [
        ...prev,
        {
          questionId: currentQuestion.id,
          selectedIndex: optIndex,
          isCorrect,
          timedOut: wasTimeout,
          skipped: wasSkip,
          elapsedMs,
        },
      ]);

      persist((prev) => {
        const mistakeSet = new Set(prev.mistakeIds);
        if (isCorrect) {
          mistakeSet.delete(currentQuestion.id);
        } else if (!wasSkip) {
          mistakeSet.add(currentQuestion.id);
        }

        const seenSet = new Set(prev.seenQuestionIds);
        seenSet.add(currentQuestion.id);

        return {
          ...prev,
          mistakeIds: Array.from(mistakeSet).slice(-200),
          seenQuestionIds: Array.from(seenSet).slice(-500),
          coins: prev.coins + (isCorrect ? coinsForCorrect(activeMode) : 0),
          xp: prev.xp + (isCorrect ? XP_PER_CORRECT : 0),
          totalCorrect: prev.totalCorrect + (isCorrect ? 1 : 0),
          totalAnswered: prev.totalAnswered + (wasSkip ? 0 : 1),
          ...(activeMode === "daily"
            ? {
                dailyQuestionDate: getTodayKey(),
                dailyQuestionCorrect: isCorrect,
              }
            : {}),
        };
      });
    },
    [activeMode, currentQuestion, persist, progress.settings.soundEnabled, stopActiveSpeech]
  );

  // Countdown timer — strictly PAUSED while TTS is reading, while answered, or while any modal is open!
  useEffect(() => {
    if (
      screen !== "play" ||
      !isTimedMode ||
      answered ||
      isReading ||
      storeOpen ||
      settingsOpen ||
      Boolean(reportTarget)
    ) {
      return;
    }

    const t = setTimeout(() => {
      const next = Math.max(0, timeLeft - 1);
      if (next <= 0) {
        setTimeLeft(0);
        commitAnswer(null, false, true, false);
        return;
      }
      if (next <= 3) {
        playTick(progress.settings.soundEnabled, true);
      }
      setTimeLeft(next);
    }, 1000);

    return () => clearTimeout(t);
  }, [
    screen,
    isTimedMode,
    answered,
    isReading,
    storeOpen,
    settingsOpen,
    reportTarget,
    timeLeft,
    progress.settings.soundEnabled,
    commitAnswer,
  ]);

  // Start a round
  const startRound = useCallback(
    async (
      mode: GameMode,
      opts?: {
        category?: CategoryId | "all";
        difficulty?: Difficulty | "mixed";
        count?: number;
        questionIds?: string[];
      }
    ) => {
      stopActiveSpeech();
      if (mode === "daily" && !canStartDailyQuestion(progress)) {
        showToast("أجبت سؤال اليوم بالفعل — ارجع بكرة لسؤال جديد!");
        setScreen("home");
        return;
      }
      const cat = opts?.category ?? selectedCategory;
      const diff = opts?.difficulty ?? selectedDifficulty;
      const cnt = opts?.count ?? selectedCount;

      let chosen: Question[] = [];
      if (mode === "daily") {
        chosen = [getDailyQuestion(getTodayKey())];
      } else if (mode === "mistakes") {
        chosen = getQuestionsByIds(progress.mistakeIds).slice(0, 15);
        if (chosen.length === 0) {
          showToast("لا توجد أخطاء محفوظة للمراجعة حالياً — أحسنت!");
          return;
        }
      } else if (mode === "challenge" && opts?.questionIds?.length) {
        chosen = getQuestionsByIds(opts.questionIds).slice(0, 20);
      } else if (mode === "survival") {
        chosen = selectRoundQuestions({
          category: cat,
          difficulty: diff,
          count: 15,
          seenIds: progress.seenQuestionIds,
        });
      } else {
        chosen = selectRoundQuestions({
          category: cat,
          difficulty: diff,
          count: cnt,
          seenIds: progress.seenQuestionIds,
        });
      }

      if (chosen.length === 0) return;

      setActiveMode(mode);
      setRoundQuestions(chosen);
      setCurrentIndex(0);
      setRecords([]);
      prepareQuestionState();
      setLives(3);
      setChallengeLifelines(createChallengeLifelines());
      setSessionToken(null);
      setServerVerified(false);
      setNewlyUnlockedBadges([]);
      setLeveledUp(false);
      setRoundCoinsEarned(0);
      setRoundXpEarned(0);
      setScreen("play");

      // Request an HMAC-signed session token asynchronously for anti-cheat verification
      try {
        const res = await fetch("/api/sessions/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            category: cat,
            difficulty: diff,
            count: chosen.length,
            mode,
            questionIds: chosen.map((q) => q.id),
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { token?: string };
          if (data.token) setSessionToken(data.token);
        }
      } catch {
        // Offline / casual play continues smoothly without interruption
      }
    },
    [
      prepareQuestionState,
      progress,
      selectedCategory,
      selectedCount,
      selectedDifficulty,
      showToast,
      stopActiveSpeech,
    ]
  );

  // Finalize round and show result screen
  const finalizeRound = useCallback(
    async (finalRecords: RoundAnswerRecord[]) => {
      stopActiveSpeech();
      const total = Math.max(1, activeMode === "survival" ? finalRecords.length : roundQuestions.length);
      const correctCount = finalRecords.filter((r) => r.isCorrect).length;
      const scorePct = Math.round((correctCount / total) * 100);
      const coinsEarned = correctCount * coinsForCorrect(activeMode);
      const xpEarned = correctCount * XP_PER_CORRECT;

      const prevLevel = getLevelInfo(progress.xp - xpEarned).level;
      const newLevel = getLevelInfo(progress.xp).level;

      setRoundCoinsEarned(coinsEarned);
      setRoundXpEarned(xpEarned);
      setLeveledUp(newLevel > prevLevel);

      let unlockedNow: string[] = [];
      persist((prev) => {
        const nextStreak = computeNextStreak(prev.lastPlayedDate, prev.streak);
        const updated: UserProgress = {
          ...prev,
          gamesPlayed: prev.gamesPlayed + 1,
          bestScorePct: Math.max(prev.bestScorePct, scorePct),
          streak: nextStreak,
          lastPlayedDate: getTodayKey(),
        };
        unlockedNow = evaluateNewBadges(updated, scorePct);
        return {
          ...updated,
          unlockedBadges: [...prev.unlockedBadges, ...unlockedNow],
        };
      });
      setNewlyUnlockedBadges(unlockedNow);

      playResultFanfare(progress.settings.soundEnabled, scorePct >= 80);
      setScreen("result");

      if (sessionToken && finalRecords.length > 0) {
        try {
          const res = await fetch("/api/sessions/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              token: sessionToken,
              answers: finalRecords.map((r) => ({
                questionId: r.questionId,
                selectedIndex: r.selectedIndex,
                elapsedMs: r.elapsedMs,
              })),
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as { verified?: boolean };
            if (data.verified) setServerVerified(true);
          }
        } catch {
          // Ignore verification network error in casual offline play
        }
      }
    },
    [activeMode, persist, progress.settings.soundEnabled, progress.xp, roundQuestions.length, sessionToken, stopActiveSpeech]
  );

  const handleSelectOption = (idx: number) => {
    if (!currentQuestion || answered || eliminated.includes(idx)) return;
    // Immediately stop TTS as soon as the player chooses an answer
    stopActiveSpeech();

    const isCorrect = idx === currentQuestion.correctIndex;
    if (!isCorrect && secondChanceArmed && secondChanceUsedIdx === null) {
      setSecondChanceArmed(false);
      setSecondChanceUsedIdx(idx);
      setEliminated((prev) => [...prev, idx]);
      playWrong(progress.settings.soundEnabled);
      showToast("محاولة ثانية! اختار إجابة غيرها.");
      return;
    }

    commitAnswer(idx, isCorrect, false, false);
  };

  const handleNextQuestion = () => {
    stopActiveSpeech();
    const outOfLives = activeMode === "survival" && lives <= 0;
    const reachedEnd = currentIndex + 1 >= roundQuestions.length;

    if (outOfLives || reachedEnd) {
      void finalizeRound(records);
      return;
    }

    prepareQuestionState();
    setCurrentIndex((prev) => prev + 1);
  };

  const getLifelineCount = (id: LifelineId): number =>
    activeMode === "challenge" ? challengeLifelines[id] : progress.lifelines[id] ?? 0;

  const consumeLifeline = (id: LifelineId) => {
    if (activeMode === "challenge") {
      setChallengeLifelines((prev) => ({
        ...prev,
        [id]: Math.max(0, prev[id] - 1),
      }));
    } else {
      persist((prev) => ({
        ...prev,
        lifelines: {
          ...prev.lifelines,
          [id]: Math.max(0, (prev.lifelines[id] ?? 0) - 1),
        },
      }));
    }
  };

  const handleUseLifeline = (id: LifelineId) => {
    if (!currentQuestion || answered) return;
    if (usedLifelinesThisQ.includes(id)) return;
    if (id === "extraTime" && !isTimedMode) {
      showToast("لا يوجد عداد وقت في وضع التدريب.");
      return;
    }

    const count = getLifelineCount(id);
    if (count <= 0) {
      if (activeMode === "challenge") {
        showToast("المساعدة استُخدمت بالفعل — ولا يوجد متجر في وضع التحدي.");
        return;
      }
      setStoreHighlight(id);
      setStoreOpen(true);
      return;
    }

    consumeLifeline(id);
    setUsedLifelinesThisQ((prev) => [...prev, id]);

    switch (id) {
      case "fifty": {
        const wrongIndices = [0, 1, 2, 3].filter(
          (i) => i !== currentQuestion.correctIndex && !eliminated.includes(i)
        );
        const toHide = wrongIndices.sort(() => Math.random() - 0.5).slice(0, 2);
        setEliminated((prev) => [...prev, ...toHide]);
        showToast("تم حذف إجابتين خطأ.");
        break;
      }
      case "extraTime": {
        setTimeTotal((prev) => prev + 10);
        setTimeLeft((prev) => prev + 10);
        showToast("+10 ثوانٍ إضافية!");
        break;
      }
      case "hint": {
        setActiveHint(buildSmartHint(currentQuestion));
        break;
      }
      case "skip": {
        const nextRecords: RoundAnswerRecord[] = [
          ...records,
          {
            questionId: currentQuestion.id,
            selectedIndex: null,
            isCorrect: false,
            timedOut: false,
            skipped: true,
            elapsedMs: getElapsedSince(questionStartedAtRef.current),
          },
        ];
        stopActiveSpeech();
        setRecords(nextRecords);
        if (activeMode === "daily") {
          persist((prev) => ({
            ...prev,
            dailyQuestionDate: getTodayKey(),
            dailyQuestionCorrect: false,
          }));
        }
        showToast("تم تخطي السؤال.");
        if (currentIndex + 1 >= roundQuestions.length) {
          void finalizeRound(nextRecords);
        } else {
          prepareQuestionState();
          setCurrentIndex((prev) => prev + 1);
        }
        break;
      }
      case "secondChance": {
        setSecondChanceArmed(true);
        showToast("ضعف الفرص مفعّلة لهذا السؤال!");
        break;
      }
    }
  };

  const handleBuyLifeline = (id: LifelineId) => {
    const result = purchaseLifeline(progress, id);
    if (result.ok) {
      persist((prev) => {
        const latest = purchaseLifeline(prev, id);
        return latest.ok ? latest.progress : prev;
      });
      playCoin(progress.settings.soundEnabled);
      showToast("تم الشراء وإضافة المساعدة لرصيدك!");
    } else {
      showToast("العملات غير كافية حالياً.");
    }
  };

  const handleAdReward = useCallback(
    (id: LifelineId) => {
      if (!adsSettings.rewardedEnabled) return;
      const result = grantAdReward(progress, id, getTodayKey(), adsSettings.perDay);
      if (result.ok) {
        persist((prev) => {
          const latest = grantAdReward(prev, id, getTodayKey(), adsSettings.perDay);
          return latest.ok ? latest.progress : prev;
        });
        playCoin(progress.settings.soundEnabled);
        showToast("تمت إضافة +1 مساعدة مجانية!");
      } else {
        showToast("وصلت للحد اليومي للإعلانات المجانية.");
      }
    },
    [adsSettings.perDay, adsSettings.rewardedEnabled, persist, progress, showToast]
  );

  const updateSettings = (patch: Partial<UserSettings>) => {
    persist((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ...patch,
      },
    }));
  };

  const toggleThemeQuick = () => {
    updateSettings({ theme: resolvedTheme === "dark" ? "light" : "dark" });
  };

  // Result metrics
  const resultCorrect = records.filter((r) => r.isCorrect).length;
  const resultTotal = Math.max(1, activeMode === "survival" ? records.length : roundQuestions.length);
  const resultScorePct = Math.round((resultCorrect / resultTotal) * 100);
  const resultLabel =
    selectedCategory === "all"
      ? "تحدي متنوع"
      : CATEGORY_MAP[selectedCategory]?.name ?? "تحدي";

  const challengeUrl = useMemo(() => {
    if (typeof window === "undefined" || roundQuestions.length === 0) return "";
    const token = encodeChallengeToken({
      title: resultLabel,
      questionIds: roundQuestions.map((q) => q.id),
      creatorScorePct: resultScorePct,
    });
    return `${window.location.origin}/?challenge=${token}`;
  }, [resultLabel, resultScorePct, roundQuestions]);

  // Circular timer SVG geometry
  const ringRadius = 23;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset =
    timeTotal > 0 ? ringCirc * (1 - Math.max(0, Math.min(1, timeLeft / timeTotal))) : 0;

  return (
    <>
      <Header
        coins={progress.coins}
        streak={progress.streak}
        resolvedTheme={resolvedTheme}
        onToggleTheme={toggleThemeQuick}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenStore={() => {
          setStoreHighlight(null);
          setStoreOpen(true);
        }}
        showStats={screen !== "play"}
      />

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}

      <main className="app-container">
        {screen === "home" && (
          <>
            <section className="hero-card" aria-label="ملخص التقدم">
              <div className="hero-top">
                <div>
                  <h1 className="hero-title">جاهز تتحدى معلوماتك؟</h1>
                  <p className="hero-subtitle">
                    العب فوراً بدون تسجيل — {QUESTIONS.length} سؤال في 9 تصنيفات
                  </p>
                </div>
                <span className="level-badge">
                  <Sparkles size={15} aria-hidden="true" />
                  المستوى {levelInfo.level}
                </span>
              </div>

              <div className="xp-track" aria-label={`التقدم نحو المستوى التالي ${levelInfo.pct}%`}>
                <div className="xp-fill" style={{ width: `${levelInfo.pct}%` }} />
              </div>

              <div className="hero-stats-row">
                <div className="hero-stat">
                  <strong>{progress.streak}</strong>
                  <span>أيام متتالية</span>
                </div>
                <div className="hero-stat">
                  <strong>{progress.gamesPlayed}</strong>
                  <span>جولات لعبتها</span>
                </div>
                <div className="hero-stat">
                  <strong>{progress.bestScorePct}%</strong>
                  <span>أفضل نتيجة</span>
                </div>
              </div>
            </section>

            {incomingChallenge && (
              <div className="challenge-banner" role="region" aria-label="تحدي وارد من صديق">
                <div>
                  <strong>
                    <Swords size={16} style={{ verticalAlign: "middle", marginLeft: 6 }} />
                    تحدي وارد: {incomingChallenge.title}
                  </strong>
                  <span>
                    {incomingChallenge.questionIds.length} أسئلة بنفس الترتيب
                    {incomingChallenge.creatorScorePct !== undefined
                      ? ` — نتيجة صديقك: ${incomingChallenge.creatorScorePct}%`
                      : ""}
                  </span>
                </div>
                <button
                  type="button"
                  id="start-incoming-challenge-btn"
                  className="btn btn-accent btn-sm"
                  onClick={() =>
                    void startRound("challenge", {
                      questionIds: incomingChallenge.questionIds,
                      count: incomingChallenge.questionIds.length,
                    })
                  }
                >
                  اقبل التحدي
                </button>
              </div>
            )}

            <section className="quick-strip" aria-label="أوضاع سريعة">
              <button
                type="button"
                id="quick-daily-btn"
                className="quick-tile"
                onClick={() => {
                  if (dailyDoneToday) {
                    showToast("أجبت سؤال اليوم بالفعل — ارجع بكرة لسؤال جديد!");
                    return;
                  }
                  void startRound("daily");
                }}
              >
                <span className="quick-tile-icon">
                  <CalendarDays size={18} />
                </span>
                <strong>سؤال اليوم</strong>
                <small>
                  {dailyDoneToday ? "مكتمل اليوم ✓" : "سؤال واحد جديد • 50 عملة"}
                </small>
              </button>

              <button
                type="button"
                id="quick-wheel-btn"
                className="quick-tile amber"
                onClick={() => setWheelOpen(true)}
              >
                <span className="quick-tile-icon">
                  <Gift size={18} />
                </span>
                <strong>عجلة الحظ</strong>
                <small>{wheelSpunToday ? "تمت اللفة اليوم" : "اربح 5–50 عملة"}</small>
              </button>

              <button
                type="button"
                id="quick-mistakes-btn"
                className="quick-tile red"
                onClick={() => void startRound("mistakes")}
              >
                <span className="quick-tile-icon">
                  <RotateCcw size={18} />
                </span>
                <strong>راجع أخطاءك</strong>
                <small>{progress.mistakeIds.length} سؤال للمراجعة</small>
              </button>

              <button
                type="button"
                id="quick-badges-btn"
                className="quick-tile green"
                onClick={() => setScreen("badges")}
              >
                <span className="quick-tile-icon">
                  <Award size={18} />
                </span>
                <strong>الشارات</strong>
                <small>
                  {progress.unlockedBadges.length} من {BADGES.length}
                </small>
              </button>
            </section>

            <section className="section-block">
              <div className="section-heading">
                <h2>اختر التصنيف</h2>
                <span>
                  {selectedCategory === "all"
                    ? "كل التصنيفات"
                    : CATEGORY_MAP[selectedCategory].name}
                </span>
              </div>

              <div className="categories-grid">
                <button
                  type="button"
                  id="cat-all"
                  className={`category-card ${selectedCategory === "all" ? "selected" : ""}`}
                  onClick={() => setSelectedCategory("all")}
                >
                  <span className="category-icon" style={{ background: "#0b8f94" }}>
                    <Sparkles size={20} />
                  </span>
                  <span className="category-meta">
                    <strong>كوكتيل شامل</strong>
                    <span>{QUESTIONS.length} سؤال</span>
                  </span>
                </button>

                {CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    id={`cat-${cat.id}`}
                    className={`category-card ${selectedCategory === cat.id ? "selected" : ""}`}
                    onClick={() => setSelectedCategory(cat.id)}
                  >
                    <span className="category-icon" style={{ background: cat.accent }}>
                      <CategoryGlyph name={cat.icon} />
                    </span>
                    <span className="category-meta">
                      <strong>{cat.shortName}</strong>
                      <span>{categoryCounts[cat.id]} سؤال</span>
                    </span>
                  </button>
                ))}
              </div>
            </section>

            <section className="options-card" aria-label="إعدادات الجولة">
              <div>
                <span className="option-row-label">الصعوبة</span>
                <div className="segmented">
                  {(
                    [
                      { id: "mixed", label: "منوّع" },
                      { id: "easy", label: "سهل" },
                      { id: "medium", label: "متوسط" },
                      { id: "hard", label: "صعب" },
                    ] as Array<{ id: Difficulty | "mixed"; label: string }>
                  ).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      className={`seg-btn ${selectedDifficulty === d.id ? "active" : ""}`}
                      onClick={() => setSelectedDifficulty(d.id)}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="option-row-label">نظام اللعب</span>
                <div className="segmented">
                  <button
                    type="button"
                    className={`seg-btn ${selectedMode === "timed" ? "active" : ""}`}
                    onClick={() => setSelectedMode("timed")}
                  >
                    بعداد {progress.settings.timerSeconds}ث
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${selectedMode === "practice" ? "active" : ""}`}
                    onClick={() => setSelectedMode("practice")}
                  >
                    تدريب حر
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${selectedMode === "survival" ? "active" : ""}`}
                    onClick={() => setSelectedMode("survival")}
                  >
                    البقاء (3 قلوب)
                  </button>
                </div>
              </div>

              {selectedMode !== "survival" && (
                <div>
                  <span className="option-row-label">عدد الأسئلة</span>
                  <div className="segmented">
                    {[5, 10, 15].map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        className={`seg-btn ${selectedCount === cnt ? "active" : ""}`}
                        onClick={() => setSelectedCount(cnt)}
                      >
                        {cnt} أسئلة
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="btn-row home-start-actions" style={{ marginTop: 4 }}>
                <button
                  type="button"
                  id="start-game-btn"
                  className="btn btn-primary"
                  onClick={() => void startRound(selectedMode)}
                >
                  <Play size={20} fill="currentColor" aria-hidden="true" />
                  <span>ابدأ الجولة</span>
                </button>
                <button
                  type="button"
                  id="quick-start-btn"
                  className="btn btn-secondary"
                  onClick={() =>
                    void startRound("timed", {
                      category: "all",
                      difficulty: "mixed",
                      count: 10,
                    })
                  }
                >
                  ابدأ بسرعة
                </button>
              </div>
            </section>
          </>
        )}

        {screen === "play" && currentQuestion && (
          <section className="play-shell" aria-label="شاشة اللعب">
            <div className="play-topbar">
              <button
                type="button"
                className="icon-btn"
                onClick={() => {
                  stopActiveSpeech();
                  setScreen("home");
                }}
                aria-label="العودة إلى الرئيسية"
              >
                <Home size={19} />
              </button>

              <div className="progress-segments" aria-label={`السؤال ${currentIndex + 1} من ${roundQuestions.length}`}>
                {roundQuestions.map((q, idx) => {
                  const rec = records[idx];
                  const cls = rec
                    ? rec.isCorrect
                      ? "done"
                      : "wrong"
                    : idx === currentIndex
                      ? "current"
                      : "";
                  return <span key={q.id} className={`progress-seg ${cls}`} />;
                })}
              </div>

              {activeMode === "survival" ? (
                <span className="lives-pill" aria-label={`القلوب المتبقية ${lives}`}>
                  {Array.from({ length: 3 }).map((_, i) => (
                    <Heart
                      key={i}
                      size={15}
                      fill={i < lives ? "currentColor" : "none"}
                      aria-hidden="true"
                    />
                  ))}
                </span>
              ) : (
                <span className="stat-chip" style={{ fontSize: "0.82rem" }}>
                  {currentIndex + 1}/{roundQuestions.length}
                </span>
              )}
            </div>

            <div className="play-meta-row">
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span className="cat-badge">
                  <CategoryGlyph name={CATEGORY_MAP[currentQuestion.category].icon} size={14} />
                  {CATEGORY_MAP[currentQuestion.category].name}
                </span>
                {activeMode === "challenge" && (
                  <span className="cat-badge" style={{ color: "var(--warning)", borderColor: "var(--accent)" }}>
                    <Swords size={14} />
                    وضع التحدي
                  </span>
                )}
                {isReading && (
                  <span className="timer-status-pill">
                    <Volume2 size={14} />
                    العداد ينتظر انتهاء القراءة
                  </span>
                )}
              </div>

              {isTimedMode && (
                <div
                  className={`timer-ring ${isReading ? "reading" : timeLeft <= 3 ? "urgent" : ""}`}
                  aria-label={`الوقت المتبقي ${timeLeft} ثانية`}
                >
                  <svg viewBox="0 0 56 56">
                    <circle className="timer-ring-bg" cx="28" cy="28" r={ringRadius} />
                    <circle
                      className="timer-ring-fg"
                      cx="28"
                      cy="28"
                      r={ringRadius}
                      strokeDasharray={ringCirc}
                      strokeDashoffset={ringOffset}
                    />
                  </svg>
                  <span className="timer-ring-text">{timeLeft}</span>
                </div>
              )}
            </div>

            <article className="question-card">
              <h1 className="question-text">{currentQuestion.text}</h1>

              {/* Voice read button appears ONLY if enabled inside Settings */}
              {progress.settings.ttsEnabled && (
                <div className="question-controls">
                  <button
                    type="button"
                    id="play-tts-btn"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      if (isReading) {
                        stopActiveSpeech();
                      } else {
                        speakQuestionNow(currentQuestion, false);
                      }
                    }}
                  >
                    <Volume2 size={17} aria-hidden="true" />
                    <span>{isReading ? "إيقاف القراءة" : "اقرأ السؤال"}</span>
                  </button>
                </div>
              )}

              {activeHint && (
                <div className="hint-box" role="note">
                  <Lightbulb size={18} color="var(--warning)" aria-hidden="true" />
                  <span>{activeHint}</span>
                </div>
              )}
            </article>

            <div className="options-list">
              {currentQuestion.options.map((opt, idx) => {
                const isEliminated = eliminated.includes(idx);
                const isCorrectOpt = idx === currentQuestion.correctIndex;
                const isSelected = selectedOption === idx;
                const isSecondTryWrong = secondChanceUsedIdx === idx;

                let stateClass = "";
                if (answered) {
                  if (isCorrectOpt) stateClass = "correct";
                  else if (isSelected) stateClass = "wrong";
                } else if (isSecondTryWrong) {
                  stateClass = "second-try";
                } else if (isEliminated) {
                  stateClass = "eliminated";
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    id={`answer-opt-${idx}`}
                    className={`answer-btn ${stateClass}`}
                    disabled={answered || isEliminated}
                    onClick={() => handleSelectOption(idx)}
                  >
                    <span className="answer-letter">{ARABIC_LETTERS[idx]}</span>
                    <span className="answer-label">{opt}</span>
                    {answered && isCorrectOpt && <Check size={20} color="var(--success)" />}
                    {answered && isSelected && !isCorrectOpt && (
                      <X size={20} color="var(--danger)" />
                    )}
                  </button>
                );
              })}
            </div>

            {activeMode !== "daily" && (
              <div className="lifelines-bar" aria-label="وسائل المساعدة">
                {LIFELINES.map((item) => {
                  const count = getLifelineCount(item.id);
                  const alreadyUsed = usedLifelinesThisQ.includes(item.id);
                  const disabledByMode = item.id === "extraTime" && !isTimedMode;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      id={`lifeline-${item.id}`}
                      className={`lifeline-btn ${alreadyUsed || disabledByMode ? "used" : ""} ${
                        count <= 0 ? "empty" : ""
                      }`}
                      disabled={answered || alreadyUsed || disabledByMode}
                      onClick={() => handleUseLifeline(item.id)}
                      aria-label={`${item.name} — المتاح ${count}`}
                    >
                      <span className={`lifeline-count ${count <= 0 ? "plus" : ""}`}>
                        {count > 0 ? `×${count}` : activeMode === "challenge" ? "0" : "+"}
                      </span>
                      <LifelineGlyph id={item.id} />
                      <span>{item.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <ResultSheet
              visible={answered}
              isCorrect={selectedOption === currentQuestion.correctIndex}
              timedOut={timedOut}
              correctAnswer={currentQuestion.options[currentQuestion.correctIndex]}
              explanation={currentQuestion.explanation}
              coinsPerCorrect={coinsForCorrect(activeMode)}
              isLast={
                currentIndex + 1 >= roundQuestions.length ||
                (activeMode === "survival" && lives <= 0)
              }
              onNext={handleNextQuestion}
              onReport={() => setReportTarget(currentQuestion)}
            />
          </section>
        )}

        {screen === "result" && (
          <section className="result-card" aria-label="نتيجة الجولة">
            <div className="score-ring-wrap">
              <svg viewBox="0 0 148 148">
                <circle
                  cx="74"
                  cy="74"
                  r="64"
                  fill="none"
                  stroke="var(--bg-subtle)"
                  strokeWidth="12"
                />
                <circle
                  cx="74"
                  cy="74"
                  r="64"
                  fill="none"
                  stroke={resultScorePct >= 60 ? "var(--success)" : "var(--accent)"}
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={2 * Math.PI * 64}
                  strokeDashoffset={2 * Math.PI * 64 * (1 - resultScorePct / 100)}
                />
              </svg>
              <span className="score-ring-value">{resultScorePct}%</span>
            </div>

            <h1 style={{ margin: "0 0 6px", fontSize: "1.6rem" }}>
              {resultScorePct === 100
                ? "مذهل! علامة كاملة 🏆"
                : resultScorePct >= 80
                  ? "أداء ممتاز! عاش 💪"
                  : resultScorePct >= 50
                    ? "نتيجة طيبة، كمّل وبتتحسن!"
                    : "بداية حلوة — جرّب تاني وتتعلم أكتر!"}
            </h1>

            {serverVerified && (
              <span
                className="cat-badge"
                style={{
                  color: "var(--success)",
                  borderColor: "var(--success-border)",
                  background: "var(--success-bg)",
                }}
              >
                <ShieldCheck size={15} />
                نتيجة موثّقة من الخادم
              </span>
            )}

            {leveledUp && (
              <div className="hint-box" style={{ justifyContent: "center", marginTop: 12 }}>
                <Sparkles size={18} color="var(--warning)" />
                <strong>مبروك! وصلت إلى المستوى {levelInfo.level}</strong>
              </div>
            )}

            <div className="result-stats-grid">
              <div className="result-stat-box">
                <strong style={{ color: "var(--success)" }}>{resultCorrect}</strong>
                <span>صحيح</span>
              </div>
              <div className="result-stat-box">
                <strong style={{ color: "var(--danger)" }}>
                  {Math.max(0, resultTotal - resultCorrect)}
                </strong>
                <span>خطأ / تخطي</span>
              </div>
              <div className="result-stat-box">
                <strong style={{ color: "var(--warning)" }}>+{roundCoinsEarned}</strong>
                <span>عملة</span>
              </div>
              <div className="result-stat-box">
                <strong style={{ color: "var(--primary)" }}>+{roundXpEarned}</strong>
                <span>نقطة خبرة</span>
              </div>
            </div>

            {newlyUnlockedBadges.length > 0 && (
              <div style={{ margin: "12px 0", textAlign: "center" }}>
                <p style={{ margin: "0 0 8px", fontWeight: 700, fontSize: "0.9rem" }}>
                  شارات جديدة فتحتها!
                </p>
                <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
                  {newlyUnlockedBadges.map((bid) => {
                    const def = BADGES.find((b) => b.id === bid);
                    return def ? (
                      <span key={bid} className="stat-chip coins">
                        <BadgeGlyph name={def.icon} size={15} />
                        {def.title}
                      </span>
                    ) : null;
                  })}
                </div>
              </div>
            )}

            <ShareCard
              scorePct={resultScorePct}
              correctCount={resultCorrect}
              totalCount={resultTotal}
              categoryLabel={resultLabel}
              challengeUrl={challengeUrl}
              onNotify={showToast}
            />

            <div className="btn-row" style={{ marginTop: 12 }}>
              {activeMode !== "daily" && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void startRound(activeMode === "challenge" ? "timed" : activeMode)}
                >
                  <RotateCcw size={18} />
                  العب جولة أخرى
                </button>
              )}
              <button type="button" className="btn btn-secondary" onClick={() => setScreen("home")}>
                <Home size={18} />
                الرئيسية
              </button>
            </div>

            {/* Child-safe, non-intrusive ad slot, controlled from the admin panel */}
            {adsSettings.slotEnabled &&
              (isResultBannerEnabled() ? (
                <AdBanner ariaLabel="مساحة إعلانية" />
              ) : (
                <div className="safe-ad-slot" aria-label="مساحة إعلانية">
                  {adsSettings.slotUrl ? (
                    <a
                      href={adsSettings.slotUrl}
                      target="_blank"
                      rel="noopener noreferrer sponsored"
                      className="safe-ad-link"
                    >
                      {adsSettings.slotText || "مساحة إعلانية"}
                    </a>
                  ) : (
                    <span>{adsSettings.slotText || "مساحة إعلانية"}</span>
                  )}
                </div>
              ))}
          </section>
        )}

        {screen === "badges" && (
          <section className="section-block" aria-label="شارات الإنجاز">
            <div className="section-heading">
              <h1 style={{ margin: 0, fontSize: "1.4rem" }}>شارات الإنجاز</h1>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setScreen("home")}
              >
                رجوع
              </button>
            </div>

            <div className="badges-grid">
              {BADGES.map((badge) => {
                const unlocked = progress.unlockedBadges.includes(badge.id);
                return (
                  <div
                    key={badge.id}
                    className={`badge-card ${unlocked ? "" : "locked"}`}
                  >
                    <div className="badge-icon-circle">
                      <BadgeGlyph name={badge.icon} />
                    </div>
                    <strong style={{ display: "block", fontSize: "0.96rem" }}>
                      {badge.title}
                    </strong>
                    <small style={{ color: "var(--text-muted)", fontSize: "0.8rem" }}>
                      {badge.description}
                    </small>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>

      <StoreSheet
        open={storeOpen}
        mode={activeMode}
        progress={progress}
        highlightLifeline={storeHighlight}
        adsEnabled={adsSettings.rewardedEnabled}
        adsPerDay={adsSettings.perDay}
        adDurationSeconds={adsSettings.durationSeconds}
        onClose={() => setStoreOpen(false)}
        onBuy={handleBuyLifeline}
        onWatchAdReward={handleAdReward}
      />

      <SettingsModal
        open={settingsOpen}
        settings={progress.settings}
        onClose={() => setSettingsOpen(false)}
        onUpdate={updateSettings}
        onResetProgress={() => {
          const fresh = resetProgress();
          setProgress(fresh);
          showToast("تم مسح التقدم المحلي بنجاح.");
        }}
      />

      <DailyWheelModal
        open={wheelOpen}
        alreadySpunToday={wheelSpunToday}
        onClose={() => setWheelOpen(false)}
        onWin={(amount) => {
          if (wheelSpunToday) {
            showToast("استخدمت لفتك المجانية بالفعل!");
            return;
          }
          playCoin(progress.settings.soundEnabled);
          persist((prev) => {
            if (prev.lastWheelSpinDate === getTodayKey()) return prev;
            return {
              ...prev,
              coins: prev.coins + amount,
              lastWheelSpinDate: getTodayKey(),
            };
          });
          if (wheelSpunToday) {
            showToast("استخدمت لفتك المجانية بالفعل!");
          } else {
            showToast(`كسبت ${amount} عملة من عجلة الحظ!`);
          }
        }}
      />

      <ReportModal
        open={Boolean(reportTarget)}
        questionId={reportTarget?.id ?? null}
        questionText={reportTarget?.text ?? ""}
        onClose={() => setReportTarget(null)}
        onSubmitted={showToast}
      />
    </>
  );
}

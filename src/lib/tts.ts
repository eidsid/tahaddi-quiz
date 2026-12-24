import type { TtsRate, TtsReadMode } from "./types";

const ARABIC_LETTERS = ["أ", "ب", "ج", "د"];

/**
 * Cleans Arabic symbols, abbreviations, and punctuation so browser TTS voices
 * pronounce questions clearly and naturally.
 */
export function sanitizeArabicForTts(input: string): string {
  return input
    .replaceAll("ﷺ", " صلى الله عليه وسلم ")
    .replaceAll("كم/ث", " كيلومتر في الثانية ")
    .replaceAll("م/ث", " متر في الثانية ")
    .replaceAll("كم²", " كيلومتر مربع ")
    .replaceAll("م²", " متر مربع ")
    .replaceAll("كم", " كيلومتر ")
    .replaceAll("%", " في المئة ")
    .replaceAll("٪", " في المئة ")
    .replace(/(\d+)\s*هـ(?=$|\s|[،.؟!])/g, "$1 هجرياً")
    .replace(/(\d+)\s*ق\.م\.?(?=$|\s|[،.؟!])/g, "$1 قبل الميلاد")
    .replace(/(\d+)\s*م(?=$|\s|[،.؟!])/g, "$1 ميلادياً")
    .replace(/[«»"'()[\]{}]/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function splitTtsSegments(
  questionText: string,
  options: readonly string[],
  mode: TtsReadMode
): string[] {
  const cleanedQuestion = sanitizeArabicForTts(questionText);
  const segments = cleanedQuestion
    .split(/([؟!.،؛])/)
    .reduce<string[]>((acc, part) => {
      if (!part.trim()) return acc;
      if (/^[؟!.،؛]$/.test(part) && acc.length > 0) {
        acc[acc.length - 1] = `${acc[acc.length - 1]}${part}`;
      } else {
        acc.push(part.trim());
      }
      return acc;
    }, [])
    .filter(Boolean);

  if (mode === "questionAndOptions") {
    options.forEach((opt, idx) => {
      const cleanedOpt = sanitizeArabicForTts(opt);
      if (cleanedOpt) {
        segments.push(`${ARABIC_LETTERS[idx] ?? idx + 1}: ${cleanedOpt}`);
      }
    });
  }

  return segments;
}

export function isNaturalVoice(voice: SpeechSynthesisVoice): boolean {
  const label = `${voice.name} ${voice.voiceURI}`.toLowerCase();
  return /natural|neural|online|enhanced|premium|google|wavenet|chirp/.test(label);
}

export function scoreArabicVoice(voice: SpeechSynthesisVoice): number {
  const lang = voice.lang.toLowerCase();
  if (!lang.startsWith("ar")) return -100;

  let score = 0;
  const label = `${voice.name} ${voice.voiceURI}`.toLowerCase();

  if (isNaturalVoice(voice)) score += 50;
  if (lang.includes("eg")) score += 20;
  if (label.includes("microsoft") && label.includes("online")) score += 25;
  if (label.includes("google")) score += 15;
  if (label.includes("compact")) score -= 30;
  if (voice.localService) score += 2;

  return score;
}

export function listRankedArabicVoices(): SpeechSynthesisVoice[] {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
  return window.speechSynthesis
    .getVoices()
    .filter((v) => v.lang.toLowerCase().startsWith("ar"))
    .sort((a, b) => scoreArabicVoice(b) - scoreArabicVoice(a));
}

export function pickVoiceByPreference(preferredName: string): SpeechSynthesisVoice | null {
  const voices = listRankedArabicVoices();
  if (voices.length === 0) return null;
  if (preferredName) {
    const match = voices.find((v) => v.name === preferredName);
    if (match) return match;
  }
  return voices[0];
}

export function rateToNumber(rate: TtsRate): number {
  switch (rate) {
    case "slow":
      return 0.85;
    case "fast":
      return 1.12;
    case "normal":
    default:
      return 0.96;
  }
}

export function stopSpeaking(): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore browser speech synthesis cancellation edge cases
  }
}

/**
 * Speaks segments sequentially and invokes `onDone` ONLY when the active
 * utterance sequence finishes naturally (not if cancelled by a newer run or stop).
 */
export function speakSegments(
  segments: string[],
  options: {
    voiceName: string;
    rate: TtsRate;
    onDone?: () => void;
  }
): () => void {
  if (typeof window === "undefined" || !("speechSynthesis" in window) || segments.length === 0) {
    options.onDone?.();
    return () => undefined;
  }

  let cancelled = false;
  let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

  stopSpeaking();

  const voice = pickVoiceByPreference(options.voiceName);
  const rateNum = rateToNumber(options.rate);

  const finish = () => {
    if (fallbackTimer) {
      clearTimeout(fallbackTimer);
      fallbackTimer = null;
    }
    if (!cancelled) {
      cancelled = true;
      options.onDone?.();
    }
  };

  // Safety fallback in case a mobile browser never emits `onend`
  const estimatedMs = Math.max(2500, segments.join(" ").length * 115);
  fallbackTimer = setTimeout(finish, estimatedMs);

  let index = 0;

  const speakNext = () => {
    if (cancelled) return;
    if (index >= segments.length) {
      finish();
      return;
    }

    const utterance = new SpeechSynthesisUtterance(segments[index]);
    utterance.lang = voice?.lang || "ar-EG";
    if (voice) utterance.voice = voice;
    utterance.rate = rateNum;
    utterance.pitch = 1;

    utterance.onend = () => {
      if (cancelled) return;
      index += 1;
      speakNext();
    };

    utterance.onerror = () => {
      if (cancelled) return;
      finish();
    };

    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      finish();
    }
  };

  speakNext();

  return () => {
    cancelled = true;
    if (fallbackTimer) {
      clearTimeout(fallbackTimer);
      fallbackTimer = null;
    }
    stopSpeaking();
  };
}

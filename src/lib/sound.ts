let audioCtx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = "sine",
  gainPeak = 0.14,
  startOffset = 0,
  endFreq?: number
) {
  const ctx = getContext();
  if (!ctx) return;

  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playSuccess(enabled: boolean): void {
  if (!enabled) return;
  playTone(523.25, 0.14, "triangle", 0.15, 0);
  playTone(659.25, 0.14, "triangle", 0.15, 0.08);
  playTone(783.99, 0.24, "triangle", 0.17, 0.16);
}

/** Gentle, friendly descending two-note tone ("oh-oh") instead of a harsh buzz */
export function playWrong(enabled: boolean): void {
  if (!enabled) return;
  playTone(392, 0.16, "sine", 0.13, 0, 349);
  playTone(311, 0.26, "sine", 0.12, 0.17, 261);
}

export function playTick(enabled: boolean, urgent = false): void {
  if (!enabled) return;
  playTone(urgent ? 880 : 620, 0.055, "sine", urgent ? 0.09 : 0.045, 0);
}

export function playResultFanfare(enabled: boolean, highScore: boolean): void {
  if (!enabled) return;
  if (highScore) {
    playTone(523.25, 0.14, "triangle", 0.15, 0);
    playTone(659.25, 0.14, "triangle", 0.15, 0.1);
    playTone(783.99, 0.16, "triangle", 0.16, 0.2);
    playTone(1046.5, 0.36, "triangle", 0.18, 0.32);
  } else {
    playTone(440, 0.16, "sine", 0.12, 0);
    playTone(523.25, 0.26, "sine", 0.12, 0.12);
  }
}

export function playCoin(enabled: boolean): void {
  if (!enabled) return;
  playTone(987.77, 0.08, "sine", 0.11, 0);
  playTone(1318.5, 0.18, "sine", 0.12, 0.07);
}

export function triggerHaptic(kind: "success" | "error"): void {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  try {
    navigator.vibrate(kind === "success" ? 18 : [25, 35, 25]);
  } catch {
    // Ignore on unsupported devices
  }
}

import test from "node:test";
import assert from "node:assert/strict";
import {
  applyDailyRenewals,
  canStartDailyQuestion,
  canPurchaseInMode,
  computeNextStreak,
  createChallengeLifelines,
  getLevelInfo,
  grantAdReward,
  MAX_ADS_PER_DAY,
  purchaseLifeline,
} from "../src/lib/economy.ts";
import { sanitizeArabicForTts, splitTtsSegments } from "../src/lib/tts.ts";
import {
  constantTimeEqual,
  signSessionToken,
  verifySessionToken,
} from "../src/lib/security.ts";
import { createDefaultProgress, sanitizeProgress } from "../src/lib/storage.ts";
import {
  generateAdminSessionToken,
  hashAdminPassword,
  hashAdminSessionToken,
  verifyAdminPassword,
} from "../src/lib/admin-auth.ts";

test("HMAC session token verifies cleanly and rejects tampering", () => {
  process.env.SESSION_SECRET = "test_secret_with_more_than_32_characters_12345";
  const token = signSessionToken({
    sid: "session-test-1",
    qids: ["gen-01", "geo-02"],
    mode: "challenge",
    iat: Date.now(),
    exp: Date.now() + 60_000,
  });

  const ok = verifySessionToken(token);
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.deepEqual(ok.payload.qids, ["gen-01", "geo-02"]);
    assert.equal(ok.payload.mode, "challenge");
  }

  // Tamper with payload
  const [, sig] = token.split(".");
  const fakePayload = Buffer.from(
    JSON.stringify({ sid: "hacked", qids: ["gen-01"], mode: "challenge", iat: 1, exp: Date.now() + 60_000 }),
    "utf8"
  ).toString("base64url");
  const bad = verifySessionToken(`${fakePayload}.${sig}`);
  assert.equal(bad.valid, false);
});

test("constantTimeEqual distinguishes equal and unequal strings safely", () => {
  assert.equal(constantTimeEqual("abc123", "abc123"), true);
  assert.equal(constantTimeEqual("abc123", "abc124"), false);
  assert.equal(constantTimeEqual("short", "much_longer"), false);
});

test("economy renews free lifelines daily without wiping purchased extras", () => {
  const initial = createDefaultProgress("2026-12-23");
  initial.lifelines = { fifty: 0, extraTime: 3, hint: 0, skip: 1, secondChance: 0 };
  initial.adsWatchedToday = 3;

  const renewed = applyDailyRenewals(initial, "2026-12-24");
  assert.equal(renewed.lifelines.fifty, 1);
  assert.equal(renewed.lifelines.extraTime, 3); // preserved!
  assert.equal(renewed.lifelines.hint, 1);
  assert.equal(renewed.adsWatchedToday, 0);
});

test("daily question is unavailable after it has been completed", () => {
  const initial = createDefaultProgress("2026-12-24");
  assert.equal(canStartDailyQuestion(initial, "2026-12-24"), true);

  const completed = {
    ...initial,
    dailyQuestionDate: "2026-12-24",
  };
  assert.equal(canStartDailyQuestion(completed, "2026-12-24"), false);
  assert.equal(canStartDailyQuestion(completed, "2026-12-25"), true);
});

test("store purchase, daily ad cap, and challenge mode lock behave strictly", () => {
  assert.equal(canPurchaseInMode("challenge"), false);
  assert.equal(canPurchaseInMode("timed"), true);

  const challengeSet = createChallengeLifelines();
  assert.deepEqual(challengeSet, {
    fifty: 1,
    extraTime: 1,
    hint: 1,
    skip: 1,
    secondChance: 1,
  });

  const p = createDefaultProgress("2026-12-24");
  p.coins = 12;
  const buyOk = purchaseLifeline(p, "fifty"); // costs 10
  assert.equal(buyOk.ok, true);
  if (buyOk.ok) {
    assert.equal(buyOk.progress.coins, 2);
    const buyFail = purchaseLifeline(buyOk.progress, "fifty");
    assert.equal(buyFail.ok, false);
  }

  let adState = createDefaultProgress("2026-12-24");
  for (let i = 0; i < MAX_ADS_PER_DAY; i += 1) {
    const res = grantAdReward(adState, "hint", "2026-12-24");
    assert.equal(res.ok, true);
    if (res.ok) adState = res.progress;
  }
  const overCap = grantAdReward(adState, "hint", "2026-12-24");
  assert.equal(overCap.ok, false);
});

test("TTS sanitizer expands Arabic symbols and splits options cleanly", () => {
  const cleaned = sanitizeArabicForTts("سرعة الضوء 300000 كم/ث في عام 1453 م بنسبة 100% ﷺ");
  assert.ok(cleaned.includes("كيلومتر في الثانية"));
  assert.ok(cleaned.includes("صلى الله عليه وسلم"));
  assert.ok(cleaned.includes("في المئة"));
  assert.ok(cleaned.includes("ميلادياً"));

  const segs = splitTtsSegments("ما عاصمة مصر؟", ["القاهرة", "الجيزة", "الإسكندرية", "أسوان"], "questionAndOptions");
  assert.equal(segs.length, 5);
  assert.ok(segs[1].startsWith("أ:"));
});

test("streak and level math stay consistent", () => {
  assert.equal(computeNextStreak(null, 0, "2026-12-24"), 1);
  assert.equal(computeNextStreak("2026-12-23", 4, "2026-12-24"), 5);
  assert.equal(computeNextStreak("2026-12-20", 4, "2026-12-24"), 1);

  const lvl = getLevelInfo(235);
  assert.equal(lvl.level, 3);
  assert.equal(lvl.currentXp, 35);
});

test("admin password hashing verifies the right password and rejects wrong ones", async () => {
  const hash = await hashAdminPassword("StrongPass123!");
  assert.match(hash, /^pbkdf2\$100000\$/);
  assert.equal(await verifyAdminPassword("StrongPass123!", hash), true);
  assert.equal(await verifyAdminPassword("WrongPass123!", hash), false);
  assert.equal(await verifyAdminPassword("StrongPass123!", "not-a-hash"), false);
  const second = await hashAdminPassword("StrongPass123!");
  assert.notEqual(hash, second);
});

test("admin session tokens are random and hashed before storage", async () => {
  const token = generateAdminSessionToken();
  assert.ok(token.length >= 40);
  assert.notEqual(token, generateAdminSessionToken());
  const hash = await hashAdminSessionToken(token);
  assert.equal(hash, await hashAdminSessionToken(token));
  assert.notEqual(hash, token);
});

test("corrupted local progress fields fall back to safe values", () => {
  const sanitized = sanitizeProgress({
    coins: "many" as unknown as number,
    xp: -20,
    bestScorePct: 900,
    lifelines: {
      fifty: "bad",
      extraTime: -3,
      hint: 2,
      skip: 1,
      secondChance: 1,
    } as unknown as ReturnType<typeof createDefaultProgress>["lifelines"],
    settings: {
      timerSeconds: "bad",
      theme: "neon",
      soundEnabled: "yes",
    } as unknown as ReturnType<typeof createDefaultProgress>["settings"],
  });

  assert.equal(sanitized.coins, 20);
  assert.equal(sanitized.xp, 0);
  assert.equal(sanitized.bestScorePct, 100);
  assert.equal(sanitized.lifelines.extraTime, 1);
  assert.equal(sanitized.settings.timerSeconds, 10);
  assert.equal(sanitized.settings.theme, "auto");
  assert.equal(sanitized.settings.soundEnabled, true);
});

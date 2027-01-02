import test from "node:test";
import assert from "node:assert/strict";
import {
  getAdsConfig,
  getAdsTxtPublisherId,
  isAdSenseEnabled,
  isResultBannerEnabled,
  isRewardedAdEnabled,
} from "../src/lib/ads.ts";
import {
  checkRateLimit,
  checkRedisHealth,
  isRedisConfigured,
} from "../src/lib/rate-limit.ts";
import {
  DEFAULT_SITE_SETTINGS,
  sanitizeSiteSettings,
} from "../src/lib/site-settings.ts";

test("rate-limit falls back to memory safely when Upstash Redis env vars are unset", async () => {
  const prevUrl = process.env.UPSTASH_REDIS_REST_URL;
  const prevToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;

  try {
    assert.equal(isRedisConfigured(), false);
    const health = await checkRedisHealth();
    assert.equal(health.configured, false);
    assert.equal(health.mode, "memory_fallback");

    const key = `infra-test-${Date.now()}`;
    const r1 = await checkRateLimit(key, 2, 60);
    const r2 = await checkRateLimit(key, 2, 60);
    const r3 = await checkRateLimit(key, 2, 60);
    assert.equal(r1.source, "memory");
    assert.equal(r1.allowed, true);
    assert.equal(r2.allowed, true);
    assert.equal(r3.allowed, false);
  } finally {
    if (prevUrl !== undefined) process.env.UPSTASH_REDIS_REST_URL = prevUrl;
    if (prevToken !== undefined) process.env.UPSTASH_REDIS_REST_TOKEN = prevToken;
  }
});

test("ads config validates publisher ID format and disables safely by default", () => {
  const prevEnabled = process.env.NEXT_PUBLIC_ADS_ENABLED;
  const prevClient = process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID;
  const prevResult = process.env.NEXT_PUBLIC_ADSENSE_RESULT_SLOT_ID;
  const prevRewarded = process.env.NEXT_PUBLIC_ADSENSE_REWARDED_SLOT_ID;

  try {
    process.env.NEXT_PUBLIC_ADS_ENABLED = "false";
    process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID = "ca-pub-1234567890123456";
    assert.equal(isAdSenseEnabled(), false);

    process.env.NEXT_PUBLIC_ADS_ENABLED = "true";
    process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID = "invalid-id";
    assert.equal(isAdSenseEnabled(), false);
    assert.equal(getAdsTxtPublisherId("invalid-id"), "");

    process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID = "ca-pub-1234567890123456";
    process.env.NEXT_PUBLIC_ADSENSE_RESULT_SLOT_ID = "1122334455";
    process.env.NEXT_PUBLIC_ADSENSE_REWARDED_SLOT_ID = "";
    assert.equal(isAdSenseEnabled(), true);
    assert.equal(isResultBannerEnabled(), true);
    assert.equal(isRewardedAdEnabled(), false);
    assert.equal(getAdsTxtPublisherId(getAdsConfig().clientId), "pub-1234567890123456");
  } finally {
    if (prevEnabled !== undefined) process.env.NEXT_PUBLIC_ADS_ENABLED = prevEnabled;
    else delete process.env.NEXT_PUBLIC_ADS_ENABLED;
    if (prevClient !== undefined) process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID = prevClient;
    else delete process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID;
    if (prevResult !== undefined) process.env.NEXT_PUBLIC_ADSENSE_RESULT_SLOT_ID = prevResult;
    else delete process.env.NEXT_PUBLIC_ADSENSE_RESULT_SLOT_ID;
    if (prevRewarded !== undefined) process.env.NEXT_PUBLIC_ADSENSE_REWARDED_SLOT_ID = prevRewarded;
    else delete process.env.NEXT_PUBLIC_ADSENSE_REWARDED_SLOT_ID;
  }
});

test("sanitizeSiteSettings rejects unsafe ad URLs and restores safe defaults", () => {
  const sanitized = sanitizeSiteSettings({
    theme: "unknown-theme",
    ads: {
      rewardedEnabled: true,
      perDay: 99,
      durationSeconds: 1,
      slotEnabled: true,
      slotText: "  إعلان آمن  ",
      slotUrl: "javascript:alert(1)",
    },
  });

  assert.equal(sanitized.theme, DEFAULT_SITE_SETTINGS.theme);
  assert.equal(sanitized.ads.perDay, DEFAULT_SITE_SETTINGS.ads.perDay);
  assert.equal(sanitized.ads.durationSeconds, DEFAULT_SITE_SETTINGS.ads.durationSeconds);
  assert.equal(sanitized.ads.slotText, "إعلان آمن");
  assert.equal(sanitized.ads.slotUrl, "");
});

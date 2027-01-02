/**
 * Central Google AdSense & Rewarded Ads configuration.
 * All IDs are supplied via public environment variables so nothing
 * is hardcoded and ads stay safely disabled until configured.
 */

export interface AdsConfig {
  enabled: boolean;
  clientId: string;
  resultSlotId: string;
  rewardedSlotId: string;
}

const PUB_ID_PATTERN = /^ca-pub-\d{10,20}$/;

function cleanEnv(value: string | undefined): string {
  return (value ?? "").trim();
}

export function getAdsConfig(): AdsConfig {
  const enabledFlag = cleanEnv(process.env.NEXT_PUBLIC_ADS_ENABLED).toLowerCase() === "true";
  const clientId = cleanEnv(process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID);
  const resultSlotId = cleanEnv(process.env.NEXT_PUBLIC_ADSENSE_RESULT_SLOT_ID);
  const rewardedSlotId = cleanEnv(process.env.NEXT_PUBLIC_ADSENSE_REWARDED_SLOT_ID);

  return {
    enabled: enabledFlag && PUB_ID_PATTERN.test(clientId),
    clientId,
    resultSlotId,
    rewardedSlotId,
  };
}

export function isAdSenseEnabled(): boolean {
  return getAdsConfig().enabled;
}

export function isResultBannerEnabled(): boolean {
  const cfg = getAdsConfig();
  return cfg.enabled && cfg.resultSlotId.length > 0;
}

export function isRewardedAdEnabled(): boolean {
  const cfg = getAdsConfig();
  return cfg.enabled && cfg.rewardedSlotId.length > 0;
}

/**
 * Converts `ca-pub-1234567890` to `pub-1234567890` for ads.txt.
 */
export function getAdsTxtPublisherId(clientId: string): string {
  if (!PUB_ID_PATTERN.test(clientId)) return "";
  return clientId.replace(/^ca-/, "");
}

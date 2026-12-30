import { getAdsConfig, getAdsTxtPublisherId } from "@/lib/ads";

export const dynamic = "force-dynamic";

export function GET() {
  const cfg = getAdsConfig();
  const pubId = getAdsTxtPublisherId(cfg.clientId);

  const body = pubId
    ? `google.com, ${pubId}, DIRECT, f08c47fec0942fa0\n`
    : "# Google AdSense publisher ID not configured yet (set NEXT_PUBLIC_ADSENSE_CLIENT_ID).\n";

  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, must-revalidate",
    },
  });
}

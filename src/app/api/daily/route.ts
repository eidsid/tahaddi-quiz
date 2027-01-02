import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { toPublicQuestion } from "@/data/helpers";
import { getDailyQuestionFromSource } from "@/lib/questions-source";
import { getTodayKey } from "@/lib/economy";

// Caches must revalidate with the ETag so question edits show up immediately.
const DAILY_CACHE_CONTROL = "public, max-age=0, s-maxage=0, must-revalidate";

// Edge proxies may weaken the ETag (W/"..."), so compare weak and strong forms.
function etagMatches(header: string | null, etag: string): boolean {
  if (!header) return false;
  return header
    .split(",")
    .some((part) => part.trim().replace(/^W\//, "") === etag);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const stripAnswers = url.searchParams.get("mode") === "public";
  const dateKey = getTodayKey();
  const question = await getDailyQuestionFromSource(dateKey);

  const body = JSON.stringify({
    date: dateKey,
    question: stripAnswers ? toPublicQuestion(question) : question,
  });
  const etag = `"${crypto.createHash("sha256").update(body).digest("hex").slice(0, 16)}"`;

  if (etagMatches(request.headers.get("if-none-match"), etag)) {
    return new NextResponse(null, {
      status: 304,
      headers: { ETag: etag, "Cache-Control": DAILY_CACHE_CONTROL },
    });
  }

  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ETag: etag,
      "Cache-Control": DAILY_CACHE_CONTROL,
    },
  });
}

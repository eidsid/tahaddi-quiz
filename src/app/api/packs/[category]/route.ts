import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { toPublicQuestion } from "@/data/helpers";
import { VALID_CATEGORY_IDS } from "@/lib/categories";
import { getQuestionsSnapshot } from "@/lib/questions-source";

// Caches must revalidate with the ETag so question edits show up immediately.
const PACK_CACHE_CONTROL = "public, max-age=0, s-maxage=0, must-revalidate";

// Edge proxies may weaken the ETag (W/"..."), so compare weak and strong forms.
function etagMatches(header: string | null, etag: string): boolean {
  if (!header) return false;
  return header
    .split(",")
    .some((part) => part.trim().replace(/^W\//, "") === etag);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ category: string }> }
) {
  const { category } = await context.params;
  const normalized = category.toLowerCase();

  if (normalized !== "all" && !VALID_CATEGORY_IDS.has(normalized)) {
    return NextResponse.json({ error: "category_not_found" }, { status: 404 });
  }

  const url = new URL(request.url);
  // Competitive mode can pass ?mode=public to strip correctIndex & explanation from edge payload
  const stripAnswers = url.searchParams.get("mode") === "public";

  const { questions } = await getQuestionsSnapshot();
  const filtered =
    normalized === "all"
      ? questions
      : questions.filter((q) => q.category === normalized);

  const payload = {
    category: normalized,
    version: "1",
    count: filtered.length,
    questions: stripAnswers ? filtered.map(toPublicQuestion) : filtered,
  };

  const body = JSON.stringify(payload);
  const etag = `"${crypto.createHash("sha256").update(body).digest("hex").slice(0, 16)}"`;

  if (etagMatches(request.headers.get("if-none-match"), etag)) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        ETag: etag,
        "Cache-Control": PACK_CACHE_CONTROL,
      },
    });
  }

  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ETag: etag,
      "Cache-Control": PACK_CACHE_CONTROL,
    },
  });
}

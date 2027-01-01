import { NextResponse } from "next/server";
import { toPublicQuestion } from "@/data/helpers";
import { getDailyQuestionFromSource } from "@/lib/questions-source";
import { getTodayKey } from "@/lib/economy";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const stripAnswers = url.searchParams.get("mode") === "public";
  const dateKey = getTodayKey();
  const question = await getDailyQuestionFromSource(dateKey);

  return NextResponse.json(
    {
      date: dateKey,
      question: stripAnswers ? toPublicQuestion(question) : question,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
      },
    }
  );
}

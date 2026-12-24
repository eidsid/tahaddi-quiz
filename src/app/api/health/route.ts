import { NextResponse } from "next/server";
import { QUESTIONS } from "@/data/questions";
import { CATEGORIES } from "@/lib/categories";

export async function GET() {
  return NextResponse.json(
    {
      status: "ok",
      service: "tahaddi-quiz",
      timestamp: new Date().toISOString(),
      questionCount: QUESTIONS.length,
      categoryCount: CATEGORIES.length,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}

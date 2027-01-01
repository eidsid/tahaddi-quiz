import { NextResponse } from "next/server";
import { QUESTIONS } from "@/data/questions";
import { CATEGORIES } from "@/lib/categories";
import { getDatabaseStatus } from "@/lib/db";

export async function GET() {
  const database = await getDatabaseStatus();
  return NextResponse.json(
    {
      status: "ok",
      service: "tahaddi-quiz",
      timestamp: new Date().toISOString(),
      questionCount: QUESTIONS.length,
      categoryCount: CATEGORIES.length,
      database,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}

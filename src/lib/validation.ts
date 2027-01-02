import { z } from "zod";

export const categoryIdSchema = z.enum([
  "general",
  "geography",
  "science",
  "history",
  "animals",
  "sports",
  "literature",
  "islamic",
  "technology",
]);

export const difficultySchema = z.enum(["easy", "medium", "hard"]);

export const gameModeSchema = z.enum([
  "timed",
  "practice",
  "survival",
  "daily",
  "mistakes",
  "challenge",
]);

export const startSessionSchema = z.object({
  category: z.union([categoryIdSchema, z.literal("all")]).default("all"),
  difficulty: z.union([difficultySchema, z.literal("mixed")]).default("mixed"),
  count: z.number().int().min(1).max(20).default(10),
  mode: gameModeSchema.default("timed"),
  questionIds: z.array(z.string().min(2).max(40)).max(20).optional(),
});

export const verifySessionSchema = z.object({
  token: z.string().min(20).max(4000),
  answers: z
    .array(
      z.object({
        questionId: z.string().min(2).max(40),
        selectedIndex: z.number().int().min(0).max(3).nullable(),
        elapsedMs: z.number().int().min(0).max(120_000),
      })
    )
    .min(1)
    .max(20),
});

export const reportQuestionSchema = z.object({
  questionId: z.string().min(2).max(40),
  reason: z.enum(["wrong_answer", "typo", "unclear", "duplicate", "other"]),
  note: z.string().trim().max(400).optional(),
});

export const reportStatusSchema = z.enum(["open", "resolved", "dismissed"]);

export const adminReportUpdateSchema = z.object({
  id: z.string().trim().min(8).max(64).regex(/^[a-z0-9-]+$/i),
  status: reportStatusSchema,
});

export const adminRoleSchema = z.enum(["owner", "admin"]);

const adminEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3)
  .max(200)
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, { message: "البريد الإلكتروني غير صحيح" });

export const adminLoginSchema = z.object({
  email: adminEmailSchema,
  password: z.string().min(1).max(200),
});

export const adminForgotPasswordSchema = z.object({
  email: adminEmailSchema,
});

export const adminResetPasswordSchema = z.object({
  token: z.string().trim().min(20).max(300),
  password: z.string().min(10).max(200),
});

export const adminCreateSchema = z.object({
  email: adminEmailSchema,
  name: z.string().trim().min(2).max(80),
  password: z.string().min(10).max(200),
  role: adminRoleSchema.default("admin"),
});

export const adminUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    role: adminRoleSchema.optional(),
    active: z.boolean().optional(),
    password: z.string().min(10).max(200).optional(),
  })
  .refine(
    (value) =>
      value.name !== undefined ||
      value.role !== undefined ||
      value.active !== undefined ||
      value.password !== undefined,
    { message: "لا توجد تغييرات" }
  );

export const adminQuestionSchema = z.object({
  id: z.string().min(2).max(40).regex(/^[a-z0-9_-]+$/i),
  category: categoryIdSchema,
  difficulty: difficultySchema,
  text: z.string().trim().min(6).max(260),
  options: z.tuple([
    z.string().trim().min(1).max(120),
    z.string().trim().min(1).max(120),
    z.string().trim().min(1).max(120),
    z.string().trim().min(1).max(120),
  ]),
  correctIndex: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  explanation: z.string().trim().min(6).max(320),
  hint: z.string().trim().max(160).optional(),
});

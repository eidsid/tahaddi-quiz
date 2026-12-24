import assert from "node:assert/strict";
import { QUESTIONS } from "../src/data/questions.ts";
import { VALID_CATEGORY_IDS } from "../src/lib/categories.ts";

const ids = new Set<string>();
const texts = new Set<string>();
const catCounts: Record<string, number> = {};
const diffCounts: Record<string, number> = { easy: 0, medium: 0, hard: 0 };

for (const q of QUESTIONS) {
  assert.ok(!ids.has(q.id), `Duplicate question id: ${q.id}`);
  ids.add(q.id);

  const normalizedText = q.text.replace(/\s+/g, " ").trim();
  assert.ok(!texts.has(normalizedText), `Duplicate question text: ${normalizedText}`);
  texts.add(normalizedText);

  assert.ok(VALID_CATEGORY_IDS.has(q.category), `Invalid category on ${q.id}: ${q.category}`);
  assert.equal(q.options.length, 4, `Question ${q.id} must have exactly 4 options`);
  const uniqueOpts = new Set(q.options.map((o) => o.trim()));
  assert.equal(uniqueOpts.size, 4, `Question ${q.id} has duplicate options`);
  assert.ok(q.correctIndex >= 0 && q.correctIndex <= 3, `Invalid correctIndex on ${q.id}`);
  assert.ok(q.explanation.trim().length >= 8, `Explanation too short on ${q.id}`);

  catCounts[q.category] = (catCounts[q.category] ?? 0) + 1;
  diffCounts[q.difficulty] = (diffCounts[q.difficulty] ?? 0) + 1;
}

console.log(`✅ Question bank valid: ${QUESTIONS.length} unique questions`);
console.log("Categories:", catCounts);
console.log("Difficulties:", diffCounts);

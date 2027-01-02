import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { validateRoadmap } from "../src/lib/roadmap.ts";

test("repository TODO.md passes strict sequential roadmap gate", () => {
  const todoPath = path.join(process.cwd(), "TODO.md");
  const markdown = fs.readFileSync(todoPath, "utf8");
  const result = validateRoadmap(markdown);

  assert.equal(result.valid, true, result.errors.join("\n"));
  assert.equal(result.steps.length, 13);
  assert.equal(result.steps[0].id, "STEP-00");
  assert.equal(result.steps[0].status, "DONE");
  assert.equal(result.steps[1].id, "STEP-01");
  assert.equal(result.steps[1].status, "DONE");
  assert.equal(result.activeStep?.id, "STEP-02");
});

test("roadmap gate rejects skipping an incomplete step", () => {
  const skipped = `
### STEP-00: Init
- **Status:** \`DONE\`
- **Tasks:**
  - [x] \`S00-T1\` Setup

### STEP-01: Database
- **Status:** \`IN_PROGRESS\`
- **Tasks:**
  - [ ] \`S01-T1\` Connect DB

### STEP-02: Auth
- **Status:** \`IN_PROGRESS\`
- **Tasks:**
  - [x] \`S02-T1\` Started early
`;
  const result = validateRoadmap(skipped);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((e) => e.includes("STEP-02")));
});

test("roadmap gate rejects marking step DONE with unchecked tasks", () => {
  const incompleteDone = `
### STEP-00: Init
- **Status:** \`DONE\`
- **Tasks:**
  - [x] \`S00-T1\` Setup
  - [ ] \`S00-T2\` Forgotten task
`;
  const result = validateRoadmap(incompleteDone);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((e) => e.includes("unchecked")));
});

test("roadmap gate rejects checking tasks inside a LOCKED step", () => {
  const lockedWithChecked = `
### STEP-00: Init
- **Status:** \`DONE\`
- **Tasks:**
  - [x] \`S00-T1\` Setup

### STEP-01: Database
- **Status:** \`IN_PROGRESS\`
- **Tasks:**
  - [ ] \`S01-T1\` Connect DB

### STEP-02: Admin
- **Status:** \`LOCKED\`
- **Tasks:**
  - [x] \`S02-T1\` Cheated check
`;
  const result = validateRoadmap(lockedWithChecked);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((e) => e.includes("LOCKED")));
});

import fs from "node:fs";
import path from "node:path";
import { validateRoadmap } from "../src/lib/roadmap.ts";

const rootDir = process.cwd();
const todoPath = path.join(rootDir, "TODO.md");
const envLocalPath = path.join(rootDir, ".env.local");

if (!fs.existsSync(todoPath)) {
  console.error("❌ TODO.md was not found at repository root.");
  process.exit(1);
}

const markdown = fs.readFileSync(todoPath, "utf8");
const result = validateRoadmap(markdown);

function loadEnvKeySet(): Set<string> {
  const keys = new Set<string>();
  for (const [k, v] of Object.entries(process.env)) {
    if (v && v.trim().length > 0) keys.add(k);
  }
  if (fs.existsSync(envLocalPath)) {
    const raw = fs.readFileSync(envLocalPath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIndex = trimmed.indexOf("=");
      if (eqIndex <= 0) continue;
      const key = trimmed.slice(0, eqIndex).trim();
      const val = trimmed.slice(eqIndex + 1).trim();
      if (key && val && !val.startsWith("replace-with-")) {
        keys.add(key);
      }
    }
  }
  return keys;
}

if (!result.valid) {
  console.error("❌ Roadmap gate check FAILED! Fix the sequence violations in TODO.md:\n");
  for (const err of result.errors) {
    console.error(`  • ${err}`);
  }
  process.exit(1);
}

const showStatus = process.argv.includes("--status");
const doneCount = result.steps.filter((s) => s.status === "DONE").length;

console.log(`✅ Roadmap gate valid: ${doneCount}/${result.steps.length} steps DONE.`);

if (showStatus) {
  const configuredEnvKeys = loadEnvKeySet();
  console.log("");

  if (result.activeStep) {
    const doneTasks = result.activeStep.tasks.filter((t) => t.completed).length;
    console.log(
      `🚀 Active Step: ${result.activeStep.id} — ${result.activeStep.title} (${doneTasks}/${result.activeStep.tasks.length} tasks done)`
    );
    console.log("   Remaining Tasks:");
    for (const task of result.activeStep.tasks.filter((t) => !t.completed)) {
      console.log(`   - [ ] ${task.id}: ${task.text}`);
    }

    if (result.activeStep.requiredEnvKeys.length > 0) {
      console.log("\n   Environment Keys Needed for Active Step:");
      for (const key of result.activeStep.requiredEnvKeys) {
        const mark = configuredEnvKeys.has(key) ? "✅ set" : "⚠️  missing";
        console.log(`   - ${key}: ${mark}`);
      }
    }

    if (result.activeStep.ownerRequirements.length > 0) {
      console.log("\n   Owner Requirements (من مالك المشروع):");
      for (const req of result.activeStep.ownerRequirements) {
        console.log(`   • ${req}`);
      }
    }
  } else if (result.nextLockedStep) {
    console.log(
      `🔒 Next step waiting to be unlocked: ${result.nextLockedStep.id} — ${result.nextLockedStep.title}`
    );
  } else {
    console.log("🎉 All roadmap steps are DONE!");
  }
}

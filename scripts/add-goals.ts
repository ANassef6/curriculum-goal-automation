import fs from "node:fs";
import path from "node:path";
import type { Page } from "playwright";
import { chromium } from "playwright";
import { addOneGoal, waitForCurriculumEditor } from "../src/add-goal-flow.js";
import { loadGoals } from "../src/goals.js";
import { waitForEnter } from "../src/prompt.js";

function envInt(name: string, fallback: number): number {
  const v = process.env[name];
  if (v === undefined || v === "") return fallback;
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? n : fallback;
}

function appendLog(line: string): void {
  const logPath = process.env.RUN_LOG_PATH ?? path.join(process.cwd(), "add-goals.log");
  fs.appendFileSync(logPath, `${new Date().toISOString()} ${line}\n`, "utf8");
}

async function runBatch(
  page: Page,
  goalsFile: string,
  betweenGoalsMs: number,
  maxAttempts: number,
): Promise<void> {
  const goals = loadGoals(goalsFile);
  if (goals.length === 0) {
    throw new Error(
      `No goals in ${path.resolve(goalsFile)}. Add CSV rows (milestone, description) or JSON entries, save the file, then run again.`,
    );
  }

  console.log(`Using ${goals.length} goal(s) from ${path.resolve(goalsFile)} (just re-read from disk).`);
  appendLog(`BATCH goals=${goals.length} file=${path.resolve(goalsFile)}`);

  const surface = await waitForCurriculumEditor(page);
  console.log(`Active tab URL: ${page.url()}`);
  appendLog(`PAGE url=${page.url()}`);

  for (let i = 0; i < goals.length; i++) {
    const row = goals[i];
    const label = `${i + 1}/${goals.length}`;
    try {
      console.log(`${label} milestone=${JSON.stringify(row.milestone)} …`);
      await addOneGoal(surface, row, { betweenGoalsMs, maxAttempts });
      console.log(`${label} OK`);
      appendLog(`OK ${label} milestone=${row.milestone}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`${label} FAILED: ${msg}`);
      appendLog(`FAIL ${label} milestone=${row.milestone} err=${msg}`);
      throw err;
    }
  }
  appendLog("BATCH_DONE");
}

async function main(): Promise<void> {
  const curriculumUrl = process.env.CURRICULUM_URL?.trim();
  const startUrl = (process.env.START_URL ?? "https://portal.parent.cloud/").trim();
  const goalsFile = process.env.GOALS_FILE ?? path.join(process.cwd(), "goals.csv");
  const storagePath = process.env.STORAGE_STATE_PATH ?? path.join(process.cwd(), "storageState.json");
  if (!fs.existsSync(storagePath)) {
    throw new Error(`Missing ${storagePath}. Run: npm run bootstrap-auth`);
  }
  if (!fs.existsSync(goalsFile)) {
    throw new Error(`Missing goals file ${path.resolve(goalsFile)}. Copy goals.example.csv to goals.csv and edit it.`);
  }

  const skipConfirm = process.env.SKIP_CONFIRM === "1";
  const loop = process.env.LOOP === "1";

  // Many enterprise SPAs omit or block UI in headless Chromium; default to a visible window. Set HEADLESS=1 to opt into headless.
  const headless = process.env.HEADLESS === "1" && process.env.PWDEBUG !== "1";
  const browser = await chromium.launch({
    headless,
    channel: process.env.PW_CHROME_CHANNEL,
    slowMo: envInt("SLOW_MO_MS", 0),
  });
  const context = await browser.newContext({ storageState: storagePath });
  const page = await context.newPage();

  const betweenGoalsMs = envInt("BETWEEN_GOALS_MS", 400);
  const maxAttempts = envInt("MAX_ATTEMPTS", 3);

  const initialNav = curriculumUrl && curriculumUrl.length > 0 ? curriculumUrl : startUrl;
  appendLog(`START open=${initialNav} curriculumUrlSet=${Boolean(curriculumUrl && curriculumUrl.length > 0)}`);

  await page.goto(initialNav, { waitUntil: "domcontentloaded", timeout: 120_000 });

  let first = true;
  while (true) {
    if (!skipConfirm) {
      if (first) {
        if (curriculumUrl && curriculumUrl.length > 0) {
          console.log(
            "\nBrowser opened on CURRICULUM_URL. You can still navigate anywhere before confirming — automation always uses the **current tab URL** after you press Enter.",
          );
        } else {
          console.log(
            `\nNo CURRICULUM_URL set — opened START_URL (${startUrl}). Navigate to **any** curriculum / section (URL can change every time).`,
          );
        }
        console.log(
          "Go to the subarea where **Add goal** should run. Edit goals.csv (or set GOALS_FILE) before you confirm — the file is read only after you press Enter.\n",
        );
      } else {
        console.log("\nUpdate your goals file (milestones, descriptions) and/or navigate to another section if needed.");
      }
      await waitForEnter("Press Enter here when you are ready to import goals from disk…\n");
    }

    await runBatch(page, goalsFile, betweenGoalsMs, maxAttempts);
    console.log("\nBatch finished successfully.");

    if (!loop) break;
    first = false;
  }

  appendLog("DONE");
  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

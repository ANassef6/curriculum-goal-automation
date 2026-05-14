import type { Frame, Locator, Page } from "playwright";
import type { GoalRow } from "./goals.js";

/** Where we found "Add goal"; modal fields may live here or on the owning `Page` (portals). */
export type Surface = Page | Frame;

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function owningPage(surface: Surface): Page {
  if ("goto" in surface && typeof (surface as Page).goto === "function") {
    return surface as Page;
  }
  return (surface as Frame).page();
}

/** Search iframe first, then top document (for Radix/MUI portals). */
function layers(surface: Surface): Surface[] {
  const p = owningPage(surface);
  return surface === (p as unknown as Surface) ? [p] : [surface, p];
}

function parseIndex(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw === "") return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? n : fallback;
}

function addGoalNamePattern(): RegExp {
  const raw = process.env.ADD_GOAL_NAME_REGEX;
  if (raw && raw.length > 0) {
    try {
      return new RegExp(raw, "i");
    } catch {
      // fall through
    }
  }
  return /add\s+goal/i;
}

async function resolveAddGoalPool(surface: Surface): Promise<{ pool: Locator; count: number }> {
  const pattern = addGoalNamePattern();
  const byRole = surface.getByRole("button", { name: pattern }).or(surface.getByRole("link", { name: pattern }));
  let count = await byRole.count();
  if (count > 0) return { pool: byRole, count };
  const loose = surface.locator("button, a, [role='button']").filter({ hasText: pattern });
  count = await loose.count();
  return { pool: loose, count };
}

async function findSurfaceWithAddGoals(page: Page): Promise<Surface | null> {
  for (const frame of page.frames()) {
    const { count } = await resolveAddGoalPool(frame);
    if (count > 0) return frame;
  }
  return null;
}

/**
 * Many SPAs use a link, a div with role="button", or a name that does not include "+" in the a11y tree.
 */
async function pickAddGoalButton(surface: Surface): Promise<Locator> {
  const { pool, count } = await resolveAddGoalPool(surface);

  if (count === 0) {
    throw new Error(
      'No "Add goal" control found (tried button/link role and text on button, a, [role=button]). ' +
        "Set HEADED=1 PWDEBUG=1 to inspect the DOM, or set ADD_GOAL_NAME_REGEX / ADD_GOAL_BUTTON. " +
        "If the control lives in an iframe, this script must switch frames first.",
    );
  }

  const strategy = (process.env.ADD_GOAL_BUTTON ?? "last").toLowerCase();
  let idx: number;
  if (strategy === "first") idx = 0;
  else if (strategy === "last") idx = count - 1;
  else idx = parseIndex(strategy, count - 1);
  idx = Math.max(0, Math.min(count - 1, idx));
  return pool.nth(idx);
}

async function openMilestoneControl(surface: Surface): Promise<Locator> {
  for (const ctx of layers(surface)) {
    const byLabel = ctx.getByLabel(/milestone/i).first();
    if ((await byLabel.count()) > 0) return byLabel;
    const byRole = ctx.getByRole("combobox", { name: /milestone/i }).first();
    if ((await byRole.count()) > 0) return byRole;
    const nearHeading = ctx.getByText(/^milestones$/i).locator("..").locator("select, [role='combobox']").first();
    if ((await nearHeading.count()) > 0) return nearHeading;
  }
  return owningPage(surface).getByRole("combobox").first();
}

async function setMilestone(surface: Surface, milestone: string): Promise<void> {
  const root = owningPage(surface);
  const control = await openMilestoneControl(surface);
  await control.waitFor({ state: "visible", timeout: 30_000 });
  const tag = await control.evaluate((el) => el.tagName.toLowerCase());
  if (tag === "select") {
    await control.selectOption(milestone).catch(async () => {
      await control.selectOption({ label: milestone });
    });
    return;
  }
  await control.click();
  const optExact = root.getByRole("option", { name: new RegExp(`^${escapeRegex(milestone)}$`, "i") });
  if ((await optExact.count()) > 0) {
    await optExact.first().click();
    return;
  }
  const optLoose = root.getByRole("option", { name: new RegExp(escapeRegex(milestone), "i") });
  if ((await optLoose.count()) > 0) {
    await optLoose.first().click();
    return;
  }
  await root.getByRole("menuitem", { name: new RegExp(escapeRegex(milestone), "i") }).first().click();
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function fillGoalDescription(surface: Surface, text: string): Promise<void> {
  for (const ctx of layers(surface)) {
    const byLabel = ctx.getByLabel(/goal description/i).first();
    if ((await byLabel.count()) > 0) {
      await byLabel.fill(text);
      return;
    }
    const byRole = ctx.getByRole("textbox", { name: /goal description/i }).first();
    if ((await byRole.count()) > 0) {
      await byRole.fill(text);
      return;
    }
    const byPh = ctx.getByPlaceholder(/new learning goal/i).first();
    if ((await byPh.count()) > 0) {
      await byPh.fill(text);
      return;
    }
  }
  throw new Error("Could not find goal description field.");
}

async function optionalFill(surface: Surface, row: GoalRow): Promise<void> {
  const root = owningPage(surface);
  if (row.group) {
    for (const ctx of layers(surface)) {
      const g = ctx.getByLabel(/group/i).first();
      if ((await g.count()) > 0) {
        const tag = await g.evaluate((el) => el.tagName.toLowerCase()).catch(() => "");
        if (tag === "select") {
          await g.selectOption({ label: row.group }).catch(async () => {
            await g.selectOption({ value: row.group! });
          });
        } else {
          await g.click();
          await root.getByRole("option", { name: row.group }).click().catch(async () => {
            await root.getByText(row.group!, { exact: true }).click();
          });
        }
        break;
      }
    }
  }
  if (row.exampleLink) {
    for (const ctx of layers(surface)) {
      const ex = ctx.getByLabel(/example link/i).first();
      if ((await ex.count()) > 0) {
        await ex.fill(row.exampleLink);
        break;
      }
    }
  }
  if (row.addRemarks === true) {
    for (const ctx of layers(surface)) {
      const toggle = ctx.getByRole("switch", { name: /add remarks/i }).first();
      if ((await toggle.count()) > 0) {
        await toggle.check().catch(() => toggle.click());
        break;
      }
    }
  }
}

async function clickSaveChanges(surface: Surface): Promise<void> {
  const root = owningPage(surface);
  for (const ctx of layers(surface)) {
    const btn = ctx.getByRole("button", { name: /save changes/i }).first();
    if ((await btn.count()) > 0) {
      await btn.click();
      return;
    }
  }
  await root.getByRole("button", { name: /save changes/i }).click();
}

async function waitModalClosed(surface: Surface): Promise<void> {
  const root = owningPage(surface);
  const dialog = root.getByRole("dialog").first();
  if ((await dialog.count()) > 0) {
    await dialog.waitFor({ state: "hidden", timeout: 60_000 }).catch(async () => {
      await root.getByRole("button", { name: /save changes/i }).waitFor({ state: "detached", timeout: 60_000 });
    });
  } else {
    await sleep(500);
  }
}

async function waitForGoalModal(surface: Surface): Promise<void> {
  const root = owningPage(surface);
  const heading = root
    .getByRole("heading", { name: /goal settings/i })
    .or(surface.getByRole("heading", { name: /goal settings/i }));
  await heading
    .first()
    .waitFor({ state: "visible", timeout: 25_000 })
    .catch(() =>
      root
        .getByRole("dialog")
        .first()
        .waitFor({ state: "visible", timeout: 25_000 }),
    );
}

export type AddGoalOptions = {
  betweenGoalsMs: number;
  maxAttempts: number;
};

/**
 * Wait for SPA + editor so "Add goal" exists (avoids racing domcontentloaded).
 * Scans every frame — some apps host the editor in an iframe.
 */
export async function waitForCurriculumEditor(page: Page): Promise<Surface> {
  await page.waitForLoadState("networkidle", { timeout: 45_000 }).catch(() => {});
  const root = page;
  const pwField = root.locator('input[type="password"], input[name*="password" i]');
  if (await pwField.first().isVisible().catch(() => false)) {
    throw new Error(
      "A password field is visible — the saved session is probably expired. Run `npm run bootstrap-auth` again and save a fresh storageState.json.",
    );
  }
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    const surface = await findSurfaceWithAddGoals(page);
    if (surface) {
      const { pool } = await resolveAddGoalPool(surface);
      await pool.first().waitFor({ state: "visible", timeout: 10_000 });
      return surface;
    }
    await sleep(400);
  }
  throw new Error(
    "Timed out waiting for an Add goal control. Open CURRICULUM_URL in a normal tab: confirm you see Add goal on that exact URL (right subarea selected). If the label differs, set ADD_GOAL_NAME_REGEX. If you used HEADLESS=1, try without it (this portal often blocks headless Chromium).",
  );
}

export async function addOneGoal(surface: Surface, row: GoalRow, opts: AddGoalOptions): Promise<void> {
  const page = owningPage(surface);
  let lastErr: unknown;
  for (let attempt = 1; attempt <= opts.maxAttempts; attempt++) {
    try {
      const addBtn = await pickAddGoalButton(surface);
      await addBtn.scrollIntoViewIfNeeded();
      await addBtn.click({ timeout: 30_000 });
      await waitForGoalModal(surface);
      await setMilestone(surface, row.milestone);
      await fillGoalDescription(surface, row.description);
      await optionalFill(surface, row);
      await clickSaveChanges(surface);
      await waitModalClosed(surface);
      if (opts.betweenGoalsMs > 0) await sleep(opts.betweenGoalsMs);
      return;
    } catch (e) {
      lastErr = e;
      if (attempt < opts.maxAttempts) {
        await sleep(800 * attempt);
        await page.keyboard.press("Escape").catch(() => {});
        await sleep(300);
      }
    }
  }
  throw lastErr;
}

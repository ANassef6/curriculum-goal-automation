import path from "node:path";
import { chromium } from "playwright";
import { waitForEnter } from "../src/prompt.js";

const storagePath = process.env.STORAGE_STATE_PATH ?? path.join(process.cwd(), "storageState.json");
const startUrl = process.env.START_URL ?? "https://portal.parent.cloud/";

async function main(): Promise<void> {
  const browser = await chromium.launch({
    headless: process.env.HEADLESS === "1",
    channel: process.env.PW_CHROME_CHANNEL,
  });
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(startUrl, { waitUntil: "domcontentloaded" });
  console.log(`Opened: ${startUrl}`);
  console.log("Complete login (and MFA if needed), navigate to the curriculum page you want to automate.");
  await waitForEnter("When the correct page is visible in the browser, press Enter here to save session state…\n");
  await context.storageState({ path: storagePath });
  console.log(`Saved storage state to: ${storagePath}`);
  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

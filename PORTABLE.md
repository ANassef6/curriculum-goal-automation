# Portable install (any machine)

This folder is meant to be copied as a **zip** (see `npm run package:portable` in the repo) to another Windows, macOS, or Linux computer with **Node.js 18+**.

## 1. Extract

Unzip so you have a single folder, e.g. `curriculum-goal-automation/`, then open a terminal **inside** that folder.

## 2. Install dependencies + browser

```bash
npm ci
```

If you do not have a lockfile or use `npm install` instead, Chromium is still installed via the `postinstall` script. If Playwright browsers are missing:

```bash
npx playwright install chromium
```

## 3. Log in once on this machine

```bash
npm run bootstrap-auth
```

Complete login in the opened browser, navigate as needed, then press **Enter** in the terminal. This creates `storageState.json` (do not share it; it is like a session cookie).

## 4. Goals file

Use `goals.csv` (see `goals.example.csv`). You can copy the example:

```bash
cp goals.example.csv goals.csv   # macOS/Linux
copy goals.example.csv goals.csv # Windows cmd
```

## 5. Run the importer

```bash
npm run add-goals
```

See **README.md** for `LOOP`, `SKIP_CONFIRM`, `START_URL`, and other options.

## What was excluded from the portable zip

- `node_modules` (reinstall with `npm ci`)
- `storageState.json` (sensitive; create locally with `bootstrap-auth`)
- `playwright-report/`, `test-results/`, `*.log`, `.env*`
- `.git` (optional; omitted so the archive is smaller and safe to share)

A **backup** zip from `npm run backup` may include `.git` and `storageState.json` for restoring your own machine—do not publish that archive publicly.

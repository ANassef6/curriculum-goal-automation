# Curriculum “Add goal” automation (Playwright)

Small Node + TypeScript utilities to repeat the portal workflow: open the curriculum editor, click **Add goal**, choose **Milestones**, paste **Goal description**, then **Save Changes**—driven by a **CSV** file (JSON is still supported if you point `GOALS_FILE` at a `.json` file).

## Prerequisites

- Node.js 18+
- Permission to automate the portal per your organization’s policy

## Setup

```bash
cd curriculum-goal-automation
npm install
```

This installs Chromium for Playwright (`postinstall`).

## 1) Save a logged-in session (one-time / when session expires)

```bash
npm run bootstrap-auth
```

Defaults:

- Opens `https://portal.parent.cloud/` (override with `START_URL`)
- You complete login/MFA and navigate to the curriculum page you care about
- Press **Enter** in the terminal to write `storageState.json` (override with `STORAGE_STATE_PATH`)

## 2) Prepare goals (CSV)

Copy `goals.example.csv` to `goals.csv` (or set `GOALS_FILE` to another path). Default importer reads **`goals.csv`**.

**Columns** (first row can be a header with `milestone` and `description` in the names):

| Column | Required | Notes |
|--------|----------|--------|
| `milestone` | yes | Milestone value or label for the portal dropdown |
| `description` | yes | Goal text |
| `group` | no | Optional group label |
| `exampleLink` | no | Optional URL |
| `addRemarks` | no | `1` / `true` / `yes` to enable |

Example:

```csv
milestone,description
1,"First learning goal"
2,"Second goal, can use quotes for commas"
3,Simple text without commas
```

Optional columns (same row order as above):

```csv
milestone,description,group,exampleLink,addRemarks
1,Goal text,Math group,https://example.com,0
```

Lines starting with `#` are skipped. JSON arrays still work if `GOALS_FILE` ends with `.json`.

## 3) Run the importer

By default the script **opens the browser first**, then **waits for you to press Enter** in the terminal. Use that time to **navigate to the right curriculum and subarea** (the URL does **not** have to be fixed — you can open any `/curriculums/…` page or change it every run). Goals are **read from disk only after you press Enter**.

**Recommended (no fixed curriculum URL):** omit `CURRICULUM_URL`. The script opens `START_URL` (default `https://portal.parent.cloud/`). Log in is already in `storageState.json`; you navigate to whatever curriculum you need, then press Enter.

```powershell
npm run add-goals
```

Optional: set `START_URL` if you want a different first hop (e.g. a dashboard). Optional: set `CURRICULUM_URL` if you still want an automatic first navigation to one URL (you may navigate away before Enter).

- **`SKIP_CONFIRM=1`** — Skip the Enter prompt (for scripts); goals are loaded immediately after the page opens.
- **`LOOP=1`** — After each successful batch, prompts again so you can **change the file and/or navigate** (including a different curriculum URL) before the next run.

On macOS/Linux:

```bash
GOALS_FILE=goals.csv npm run add-goals
```

### Useful environment variables

| Variable | Purpose |
|----------|---------|
| `CURRICULUM_URL` | **Optional.** If set, the browser opens this URL first. If unset, opens `START_URL` instead — you then navigate manually to **any** curriculum (URL can change every time). |
| `START_URL` | First page to open when `CURRICULUM_URL` is not set (default: `https://portal.parent.cloud/`). |
| `GOALS_FILE` | Path to `goals.csv` (default) or any `.csv` / `.json` file. |
| `STORAGE_STATE_PATH` | Saved session file (default: `./storageState.json`). |
| `SKIP_CONFIRM=1` | Do **not** wait for Enter before loading goals (default is to wait so you can navigate + edit the file). |
| `LOOP=1` | After each batch, wait for Enter again and **re-read** the goals file for another run in the same session. |
| `HEADLESS=1` | Run without a visible window. **Many portals hide controls from headless Chromium**—leave unset for a normal window (default). |
| `PWDEBUG=1` | Playwright Inspector (forces a visible window even if `HEADLESS=1`). |
| `SLOW_MO_MS` | Slow down actions (milliseconds). |
| `BETWEEN_GOALS_MS` | Pause after each successful save (default `400`). |
| `MAX_ATTEMPTS` | Retries per goal on transient UI failure (default `3`). |
| `ADD_GOAL_BUTTON` | `first`, `last`, or `0`-based index when multiple “Add goal” buttons exist (default `last`). |
| `ADD_GOAL_NAME_REGEX` | Custom regex pattern (pattern only; `i` is applied) if the control’s label does not match `add goal`, e.g. `learning\\s+goal`. |
| `RUN_LOG_PATH` | Append-only log (default `./add-goals.log`). |
| `PW_CHROME_CHANNEL` | e.g. `chrome` to use installed Google Chrome instead of bundled Chromium. |

## Selector hardening / when the UI changes

1. Run headed with the inspector:

   ```bash
   set PWDEBUG=1
   npm run add-goals
   ```

2. Or record interactions and copy stable locators:

   ```bash
   npx playwright codegen https://portal.parent.cloud/
   ```

3. If the wrong **Add goal** is clicked (sidebar vs main panel), set `ADD_GOAL_BUTTON` to `first`, `last`, or an index.

4. For custom dropdowns, update `src/add-goal-flow.ts` (`setMilestone`) after inspecting the DOM—native `<select>` vs combobox patterns differ.

## Backup & portable zip (Windows)

From the project folder:

```powershell
npm run backup
npm run package:portable
```

Archives are written to **`dist/`**:

| Command | Purpose |
|---------|--------|
| `npm run backup` | Snapshot for **your** machine: includes `.git` and `storageState.json` if present (good for restore; do not share publicly). |
| `npm run package:portable` | **Shareable** archive: excludes `node_modules`, `storageState.json`, `.git`, logs, and Playwright reports. Recipients unzip, run `npm ci`, then `npm run bootstrap-auth`. |

See **[PORTABLE.md](PORTABLE.md)** for install steps on another OS.

> On macOS/Linux without PowerShell, zip the project yourself excluding `node_modules`, `dist`, `storageState.json`, and `.git`, keeping the same inner folder name `curriculum-goal-automation/`.

## Security

- Do **not** commit `storageState.json`; it contains session cookies.
- Prefer interactive `bootstrap-auth` over storing passwords in scripts or repos.

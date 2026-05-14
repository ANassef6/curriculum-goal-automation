import fs from "node:fs";
import path from "node:path";

export type GoalRow = {
  milestone: string;
  description: string;
  group?: string;
  exampleLink?: string;
  addRemarks?: boolean;
};

function stripBom(s: string): string {
  if (s.charCodeAt(0) === 0xfeff) return s.slice(1);
  return s;
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (!inQuotes && c === ",") {
      out.push(cur);
      cur = "";
      continue;
    }
    cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

/** Supports simple CSV: milestone,description[,group][,exampleLink][,addRemarks] */
export function parseGoalsCsv(raw: string): GoalRow[] {
  const text = stripBom(raw).replace(/\r\n/g, "\n");
  const lines = text.split("\n").map((l) => l.trim());
  const rows: GoalRow[] = [];
  let start = 0;
  if (lines[0]?.toLowerCase().includes("milestone") && lines[0]?.toLowerCase().includes("description")) {
    start = 1;
  }
  for (let i = start; i < lines.length; i++) {
    const line = lines[i];
    if (!line || line.startsWith("#")) continue;
    const cells = parseCsvLine(line);
    if (cells.length < 2) continue;
    const [milestone, description, group, exampleLink, addRemarksRaw] = cells;
    rows.push({
      milestone,
      description,
      group: group || undefined,
      exampleLink: exampleLink || undefined,
      addRemarks:
        addRemarksRaw === undefined
          ? undefined
          : ["1", "true", "yes", "y"].includes(addRemarksRaw.toLowerCase()),
    });
  }
  return rows;
}

export function parseGoalsJson(raw: string): GoalRow[] {
  const data = JSON.parse(raw) as unknown;
  if (!Array.isArray(data)) {
    throw new Error("Goals JSON file must be a JSON array");
  }
  return data.map((row, idx) => {
    if (!row || typeof row !== "object") {
      throw new Error(`Invalid row at index ${idx}`);
    }
    const r = row as Record<string, unknown>;
    const milestone = String(r.milestone ?? "");
    const description = String(r.description ?? "");
    if (!milestone || !description) {
      throw new Error(`Row ${idx}: milestone and description are required`);
    }
    return {
      milestone,
      description,
      group: r.group != null ? String(r.group) : undefined,
      exampleLink: r.exampleLink != null ? String(r.exampleLink) : undefined,
      addRemarks:
        typeof r.addRemarks === "boolean"
          ? r.addRemarks
          : r.addRemarks != null
            ? Boolean(r.addRemarks)
            : undefined,
    };
  });
}

export function loadGoals(filePath: string): GoalRow[] {
  const abs = path.resolve(filePath);
  const raw = fs.readFileSync(abs, "utf8");
  const ext = path.extname(abs).toLowerCase();
  if (ext === ".json") return parseGoalsJson(raw);
  if (ext === ".csv") return parseGoalsCsv(raw);
  throw new Error(`Unsupported goals file extension: ${ext} (use .json or .csv)`);
}

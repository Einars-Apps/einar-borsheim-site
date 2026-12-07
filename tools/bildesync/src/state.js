import { readFileSync, renameSync, writeFileSync } from "node:fs";

export function loadState(file) {
  try {
    const data = JSON.parse(readFileSync(file, "utf8"));
    const paths = Array.isArray(data?.paths) ? data.paths : [];
    return new Set(paths.map((path) => String(path || "")).filter(Boolean));
  } catch {
    return new Set();
  }
}

export function saveState(file, paths) {
  const body = `${JSON.stringify({ paths: [...paths].sort() }, null, 2)}\n`;
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, body);
  renameSync(tmp, file);
}

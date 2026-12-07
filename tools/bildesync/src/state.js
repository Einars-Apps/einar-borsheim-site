import { readFileSync, renameSync, writeFileSync } from "node:fs";

function asFileRecord(value) {
  if (!value || typeof value !== "object") return null;
  return {
    generation: value.generation != null && value.generation !== "" ? String(value.generation) : "",
    updated: value.updated ? String(value.updated) : "",
    localName: value.localName ? String(value.localName) : "",
  };
}

export function loadState(file) {
  const empty = { paths: new Set(), files: new Map() };
  try {
    const data = JSON.parse(readFileSync(file, "utf8"));
    const paths = new Set((Array.isArray(data?.paths) ? data.paths : []).map((item) => String(item || "")).filter(Boolean));
    const files = new Map();
    if (data?.files && typeof data.files === "object" && !Array.isArray(data.files)) {
      for (const [key, value] of Object.entries(data.files)) {
        const record = asFileRecord(value);
        if (key && record) files.set(key, record);
      }
    }
    return { paths, files };
  } catch {
    return empty;
  }
}

export function saveState(file, state) {
  const paths = [...(state?.paths || [])].map((item) => String(item || "")).filter(Boolean).sort();
  const files = {};
  const entries = [...(state?.files || [])].filter((entry) => entry[0]);
  entries.sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  for (const [key, value] of entries) {
    files[key] = {
      generation: value?.generation != null ? String(value.generation) : "",
      updated: value?.updated ? String(value.updated) : "",
      localName: value?.localName ? String(value.localName) : "",
    };
  }
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, `${JSON.stringify({ paths, files }, null, 2)}\n`);
  renameSync(tmp, file);
}

import { osloParts, toDate } from "./names.js";

export function stripUploadPrefix(name) {
  const base = String(name || "").replace(/\\/g, "/").split("/").pop() || "";
  const stripped = base.replace(/^\d{10,}-\d+-/, "");
  if (!stripped || stripped === base || stripped.startsWith(".") || !stripped.trim()) return base;
  return stripped;
}

export function safeFileName(name, fallback = "dokument") {
  const stripped = stripUploadPrefix(name);
  let cleaned = stripped
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/g, "");
  if (!cleaned) return fallback;
  if (cleaned.length <= 120) return cleaned;
  const dot = cleaned.lastIndexOf(".");
  const ext = dot > 0 && cleaned.length - dot <= 9 ? cleaned.slice(dot) : "";
  return `${cleaned.slice(0, 120 - ext.length).replace(/[. ]+$/g, "")}${ext}` || fallback;
}

export function documentFileName(name, storagePath) {
  const fromName = name ? safeFileName(name, "") : "";
  const fromPath = safeFileName(String(storagePath || "").split("/").pop(), "");
  const hasExt = (value) => /\.[A-Za-z0-9]{1,8}$/.test(value);
  if (fromName && (hasExt(fromName) || !fromPath)) return fromName;
  if (fromPath) return fromPath;
  return fromName || "dokument";
}

export function documentArea(storagePath) {
  const path = String(storagePath || "").replace(/^\/+/, "");
  if (/^projects\/[^/]+\/documents\/[^/].*/.test(path)) return "Dokumenter";
  if (/^projects\/[^/]+\/hms\/[^/].*/.test(path)) return "Dokumenter/HMS";
  if (/^projects\/[^/]+\/rapport\/[^/]+\.pdf$/i.test(path)) return "Dokumenter/Rapport";
  return "";
}

export function archiveFileName(fileName, when) {
  const date = toDate(when) || new Date();
  const parts = osloParts(date);
  const day = `${parts.year}-${parts.month}-${parts.day}`;
  const dot = String(fileName || "").lastIndexOf(".");
  const stem = dot > 0 ? fileName.slice(0, dot) : fileName;
  const ext = dot > 0 ? fileName.slice(dot) : "";
  return `${stem} (gammel ${day})${ext}`;
}

export function needsDownload(stored, next) {
  if (!stored) return true;
  const nextGen = next?.generation != null && String(next.generation) !== "" ? String(next.generation) : "";
  const prevGen = stored.generation != null && String(stored.generation) !== "" ? String(stored.generation) : "";
  if (nextGen && prevGen) return nextGen !== prevGen;
  const nextUpdated = next?.updated ? String(next.updated) : "";
  const prevUpdated = stored.updated ? String(stored.updated) : "";
  if (nextUpdated && prevUpdated) return nextUpdated !== prevUpdated;
  if (nextGen && !prevGen) return true;
  if (nextUpdated && !prevUpdated) return true;
  return false;
}

export function selectDocuments({ meta = [], objects = [] } = {}) {
  const chosen = new Map();
  const trashed = new Set();
  for (const doc of meta) {
    const storagePath = String(doc?.storagePath || "").replace(/^\/+/, "");
    if (!storagePath || !documentArea(storagePath)) continue;
    if (doc?.trashed === true) {
      trashed.add(storagePath);
      continue;
    }
    chosen.set(storagePath, {
      storagePath,
      name: documentFileName(doc?.name, storagePath),
      area: documentArea(storagePath),
    });
  }
  const listed = new Map();
  for (const object of objects) {
    const storagePath = String(object?.name || object?.storagePath || "").replace(/^\/+/, "");
    if (!storagePath || storagePath.endsWith("/")) continue;
    listed.set(storagePath, object);
    if (trashed.has(storagePath) || chosen.has(storagePath) || !documentArea(storagePath)) continue;
    chosen.set(storagePath, {
      storagePath,
      name: documentFileName("", storagePath),
      area: documentArea(storagePath),
    });
  }
  return [...chosen.values()].map((item) => {
    const object = listed.get(item.storagePath);
    return {
      ...item,
      generation: object?.generation != null ? String(object.generation) : "",
      updated: object?.updated ? String(object.updated) : "",
    };
  });
}

const IMAGE_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".heic", ".gif"]);

export function slug(value, fallback = "bilde") {
  const source = String(value || "")
    .replace(/æ/g, "ae")
    .replace(/Æ/g, "Ae")
    .replace(/ø/g, "o")
    .replace(/Ø/g, "O")
    .replace(/å/g, "a")
    .replace(/Å/g, "A")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "");
  const cleaned = source
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()
    .slice(0, 40);
  if (cleaned) return cleaned;
  if (fallback && fallback !== value) return slug(fallback, "bilde");
  return "bilde";
}

export function safeFolderName(name, id) {
  const cleaned = String(name || "")
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/g, "")
    .slice(0, 80)
    .replace(/[. ]+$/g, "");
  if (cleaned) return cleaned;
  const fromId = String(id || "prosjekt").replace(/[<>:"/\\|?*\u0000-\u001f]/g, "").trim();
  return fromId || "prosjekt";
}

export function osloParts(date) {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Oslo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  return Object.fromEntries(fmt.formatToParts(date).filter((part) => part.type !== "literal").map((part) => [part.type, part.value]));
}

export function fileStamp(date) {
  const parts = osloParts(date);
  return `${parts.year}-${parts.month}-${parts.day}_${parts.hour}${parts.minute}${parts.second}`;
}

export const PHOTO_AREA = "Bilder";

export function isDemoProject(data) {
  return data?.isDemo === true;
}

export function photoDate(photo) {
  return toDate(photo?.takenAt) || toDate(photo?.createdAt) || toDate(photo?.uploadedAt);
}

export function toDate(value) {
  if (value == null || value === "") return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (typeof value.toDate === "function") {
    try {
      const date = value.toDate();
      if (date instanceof Date && !Number.isNaN(date.getTime())) return date;
    } catch {
      /* vanlig tall under */
    }
  }
  if (typeof value === "object" && typeof value.seconds === "number") {
    return new Date(value.seconds * 1000 + Math.floor((value.nanoseconds || 0) / 1e6));
  }
  if (typeof value === "number" || typeof value === "string") {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return null;
}

export function isThumbPath(storagePath) {
  const path = String(storagePath || "").replace(/\\/g, "/");
  return /\/thumb-[^/]+$/i.test(path);
}

export function storagePathFromUrl(url) {
  const text = String(url || "");
  const match = text.match(/\/o\/([^?]+)/);
  if (!match) return "";
  try {
    return decodeURIComponent(match[1]).replace(/^\/+/, "");
  } catch {
    return "";
  }
}

export function originalStoragePath(photo) {
  const stored = String(photo?.storagePath || "").replace(/^\/+/, "").replace(/\\/g, "/");
  if (stored && !isThumbPath(stored)) return stored;
  const fromUrl = storagePathFromUrl(photo?.url);
  if (fromUrl && !isThumbPath(fromUrl)) return fromUrl;
  if (stored && isThumbPath(stored)) {
    const original = stored.replace(/\/thumb-([^/]+)$/i, "/$1");
    if (original !== stored && !isThumbPath(original)) return original;
  }
  return "";
}

export function extensionOf(storagePath) {
  const base = String(storagePath || "").split("/").pop() || "";
  const match = base.match(/(\.[A-Za-z0-9]{1,8})$/);
  const ext = match ? match[1].toLowerCase() : ".jpg";
  return IMAGE_EXT.has(ext) ? ext : ".jpg";
}

export function baseNameWithoutExt(storagePath) {
  const base = String(storagePath || "").split("/").pop() || "";
  return base.replace(/\.[A-Za-z0-9]{1,8}$/, "");
}

export function projectIdFromPhotoPath(docPath) {
  const match = String(docPath || "").match(/^projects\/([^/]+)\/(?:items\/[^/]+\/)?photos\/[^/]+$/);
  return match ? match[1] : "";
}

export function withCollision(fileName, reserved) {
  const set = reserved instanceof Set ? reserved : new Set(reserved || []);
  const key = (name) => String(name || "").toLowerCase();
  if (!set.has(key(fileName))) {
    set.add(key(fileName));
    return fileName;
  }
  const dot = fileName.lastIndexOf(".");
  const stem = dot > 0 ? fileName.slice(0, dot) : fileName;
  const ext = dot > 0 ? fileName.slice(dot) : "";
  let index = 2;
  let next = `${stem}_${index}${ext}`;
  while (set.has(key(next))) {
    index += 1;
    next = `${stem}_${index}${ext}`;
  }
  set.add(key(next));
  return next;
}

export function planPhoto({ photo, docPath, projectName, projectId, reserved, now = new Date() }) {
  if (photo?.trashed === true) return { skip: "papirkurv" };
  const storagePath = originalStoragePath(photo);
  if (!storagePath) return { skip: "mangler-fil" };
  const id = projectId || projectIdFromPhotoPath(docPath);
  const date = photoDate(photo) || now;
  const originalName = baseNameWithoutExt(storagePath);
  const label = slug(photo?.caption || photo?.comment || "", originalName);
  const fileName = withCollision(`${fileStamp(date)}_${label}${extensionOf(storagePath)}`, reserved);
  return {
    storagePath,
    fileName,
    folder: safeFolderName(projectName, id),
    area: PHOTO_AREA,
  };
}

import { captureMillis, sortPhotos } from "./photos.js";
import { photoWhen } from "./place.js";
import { zipStore } from "./zip.js";

function osloStamp(time) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Oslo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(time));
  const pick = (type) => parts.find((part) => part.type === type)?.value || "";
  return `${pick("year")}-${pick("month")}-${pick("day")}_${pick("hour")}${pick("minute")}`;
}

function photoExt(photo) {
  const source = String(photo?.name || photo?.url || "").split("?")[0].toLowerCase();
  if (source.endsWith(".png")) return "png";
  if (source.endsWith(".webp")) return "webp";
  return "jpg";
}

export function zipPhotoFileName(photo, index) {
  const time = captureMillis(photo);
  const stamp = time == null ? "uten-dato" : osloStamp(time);
  const n = String(index + 1).padStart(2, "0");
  return `${stamp}_${n}.${photoExt(photo)}`;
}

export function workPhotoCaption(photo) {
  return String(photo?.caption || photo?.comment || photo?.itemText || "").trim();
}

export function previewWatermarkText() {
  return "Forhåndsvisning";
}

export const DEFAULT_FDV_MAINTENANCE = [
  "Sjekk og tøm sandfang 1–2 ganger i året, helst vår og høst.",
  "Spyl drensledningen ved behov, eller hvert 5.–10. år.",
  "Hold takrenner og nedløp rene.",
  "Se etter at terrenget fortsatt heller bort fra grunnmuren.",
  "Hold drenskum, utløp og inspeksjonspunkter frie for løv, jord og røtter.",
].join("\n");

export const FDV_PROBLEM_TEXT = "Ved tegn på problemer: se etter vann som blir stående, fukt ved grunnmuren, eller sandfang og nedløp som ikke tar unna. Ta kontakt hvis noe av dette dukker opp.";

export function fdvScopeLine(project = {}) {
  const day = project?.completedAt ? formatDaySafe(project.completedAt) : "";
  const when = day ? ` som ble lagt ${day}` : "";
  return `Gjelder anlegget${when}. Hva som ble gjort, står i arbeidsrapporten.`;
}

function formatDaySafe(value) {
  try {
    const date = value?.toDate ? value.toDate() : new Date(value?.seconds ? value.seconds * 1000 : value);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat("nb-NO", { day: "2-digit", month: "2-digit", year: "numeric" }).format(date);
  } catch {
    return "";
  }
}

export function fdvMaintenanceText(project = {}) {
  if (project && Object.prototype.hasOwnProperty.call(project, "fdvMaintenance")) {
    return String(project.fdvMaintenance || "").trim();
  }
  return DEFAULT_FDV_MAINTENANCE;
}

export function reportDetailSections(source = {}) {
  const sections = [];
  const solution = String(source.reportSolution || "").trim();
  const products = String(source.reportProducts || "").trim();
  const work = String(source.reportText || "").trim();
  if (solution) sections.push({ title: "Løsning", text: solution });
  if (products) sections.push({ title: "Viktige produkter", text: products });
  if (work) sections.push({ title: "Arbeid utført", text: work });
  return sections;
}

export function workDateRange(photos) {
  const times = (photos || []).map((photo) => captureMillis(photo)).filter((time) => time != null).sort((a, b) => a - b);
  if (!times.length) return "";
  const day = (time) => new Intl.DateTimeFormat("nb-NO", {
    timeZone: "Europe/Oslo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(time));
  const first = day(times[0]);
  const last = day(times[times.length - 1]);
  return first === last ? first : `${first} – ${last}`;
}

export function orderedWorkPhotos(photos) {
  return sortPhotos((photos || []).filter((photo) => photo?.url), "oldest");
}

function withLimit(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("tidsavbrudd")), ms);
    promise.then((value) => {
      clearTimeout(timer);
      resolve(value);
    }, (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

async function fetchBlob(photo, loadBlob) {
  if (typeof loadBlob === "function") return withLimit(loadBlob(photo), 20000);
  const response = await withLimit(fetch(photo.url), 20000);
  if (!response.ok) throw new Error("bilde");
  return response.blob();
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("bilde"));
    reader.readAsDataURL(blob);
  });
}

export async function compressPhotoForPdf(blob, maxDimension = 1400, quality = 0.72) {
  const bitmap = await createImageBitmap(blob);
  try {
    let { width, height } = bitmap;
    if (width > height && width > maxDimension) {
      height = Math.round((height * maxDimension) / width);
      width = maxDimension;
    } else if (height > maxDimension) {
      width = Math.round((width * maxDimension) / height);
      height = maxDimension;
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, width);
    canvas.height = Math.max(1, height);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const out = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (!out) throw new Error("bilde");
    return blobToDataUrl(out);
  } finally {
    bitmap.close?.();
  }
}

export async function buildWorkReportPhotos(photos, onProgress, loadBlob) {
  const ordered = orderedWorkPhotos(photos);
  const ready = [];
  let skipped = 0;
  for (let index = 0; index < ordered.length; index += 1) {
    const photo = ordered[index];
    onProgress?.(index + 1, ordered.length);
    try {
      const blob = await fetchBlob(photo, loadBlob);
      ready.push({
        dataUrl: await compressPhotoForPdf(blob),
        when: photoWhen(photo),
        caption: workPhotoCaption(photo),
      });
    } catch (error) {
      console.error(error);
      skipped += 1;
    }
  }
  return { photos: ready, skipped, total: ordered.length };
}

export async function buildPhotoZip(photos, onProgress, loadBlob) {
  const ordered = orderedWorkPhotos(photos);
  const files = [];
  let skipped = 0;
  for (let index = 0; index < ordered.length; index += 1) {
    const photo = ordered[index];
    onProgress?.(index + 1, ordered.length);
    try {
      const blob = await fetchBlob(photo, loadBlob);
      files.push({
        name: zipPhotoFileName(photo, files.length),
        bytes: new Uint8Array(await blob.arrayBuffer()),
      });
    } catch (error) {
      console.error(error);
      skipped += 1;
    }
  }
  return { blob: new Blob([zipStore(files)], { type: "application/zip" }), skipped, count: files.length };
}

export const REPORT_PDF_MAX_BYTES = 25 * 1024 * 1024;
export const GENERATED_REPORT_NAME = "sluttrapport.pdf";

const PDF_NAME = /^[A-Za-z0-9_.-]+\.pdf$/;

export function safeReportPdfName(filename) {
  const raw = String(filename || "").replace(/\\/g, "/").split("/").pop() || "";
  const withoutExt = raw.replace(/\.pdf$/i, "");
  let stem = withoutExt
    .replace(/æ/g, "ae")
    .replace(/Æ/g, "Ae")
    .replace(/ø/g, "o")
    .replace(/Ø/g, "O")
    .replace(/å/g, "a")
    .replace(/Å/g, "A");
  stem = stem.replace(/[^A-Za-z0-9_.-]+/g, "-").replace(/-+/g, "-").replace(/^[-.]+|[-.]+$/g, "");
  stem = stem.slice(0, 60);
  if (!stem) stem = "ferdig-rapport";
  let name = `${stem}.pdf`;
  if (name.toLowerCase() === GENERATED_REPORT_NAME) name = "ferdig-rapport.pdf";
  if (!PDF_NAME.test(name)) name = "ferdig-rapport.pdf";
  return name;
}

export function uniqueReportPdfName(filename, taken = []) {
  const used = new Set((taken || []).map((name) => String(name || "").toLowerCase()));
  let name = safeReportPdfName(filename);
  if (!used.has(name.toLowerCase())) return name;
  const stem = name.replace(/\.pdf$/i, "").slice(0, 54);
  let index = 2;
  while (used.has(`${stem}-${index}.pdf`.toLowerCase())) index += 1;
  return `${stem}-${index}.pdf`;
}

export function reportPdfProblem(file) {
  if (!file) return "Velg en PDF.";
  const name = String(file.name || "");
  const type = String(file.type || "").toLowerCase();
  const looksPdf = type === "application/pdf"
    || type === "application/x-pdf"
    || name.toLowerCase().endsWith(".pdf");
  if (!looksPdf) return "Filen må være en PDF.";
  if (Number(file.size) > REPORT_PDF_MAX_BYTES) return "PDF-en er for stor. Grense er 25 MB.";
  return "";
}

export function reportStoragePath(projectId, filename) {
  return `projects/${projectId}/rapport/${filename}`;
}

export function formatFileSize(bytes) {
  const size = Number(bytes);
  if (!Number.isFinite(size) || size <= 0) return "";
  if (size < 1024) return `${Math.round(size)} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} kB`;
  const mb = size / (1024 * 1024);
  return `${mb.toFixed(1).replace(".", ",")} MB`;
}

export function reportDisplayName(filename) {
  if (String(filename || "").toLowerCase() === GENERATED_REPORT_NAME) return "Sluttrapport (laget i appen)";
  return String(filename || "Rapport.pdf");
}

const REPORT_PATH = /^projects\/[^/]+\/rapport\/[A-Za-z0-9_.-]+\.pdf$/;

export function reportFileRecord({ path, name, uploadedAt } = {}) {
  const filePath = String(path || name || "").replace(/^\/+/, "");
  const full = filePath.includes("/") ? filePath : "";
  if (!REPORT_PATH.test(full)) return null;
  return {
    path: full,
    name: full.split("/").pop(),
    contentType: "application/pdf",
    uploadedAt: uploadedAt || null,
  };
}

export function normalizeReportFiles(value) {
  const byPath = new Map();
  for (const item of Array.isArray(value) ? value : []) {
    const record = reportFileRecord(item || {});
    if (record) byPath.set(record.path, record);
  }
  return [...byPath.values()];
}

export function reportFilesMissing(project) {
  return !Array.isArray(project?.reportFiles);
}

export function withReportFile(files, record) {
  if (!record?.path) return normalizeReportFiles(files);
  return [...normalizeReportFiles(files).filter((item) => item.path !== record.path), record];
}

export function withoutReportFile(files, path) {
  const target = String(path || "");
  return normalizeReportFiles(files).filter((item) => item.path !== target);
}

export function reportFilesFromListing(projectId, files) {
  return normalizeReportFiles((files || []).map((file) => reportFileRecord({
    path: file?.path || reportStoragePath(projectId, file?.name),
    name: file?.name,
    uploadedAt: file?.updated || null,
  })).filter(Boolean));
}

export function portalReportSources(project, projectId) {
  const id = String(projectId || project?.id || "").trim();
  const sources = normalizeReportFiles(project?.reportFiles);
  const pdfPath = String(project?.pdfPath || "");
  if (pdfPath) sources.push(...normalizeReportFiles([reportFileRecord({ path: pdfPath })]));
  const prefix = id ? `projects/${id}/rapport/` : "";
  const seen = new Set();
  const out = [];
  for (const item of sources) {
    if (prefix && !item.path.startsWith(prefix)) continue;
    if (seen.has(item.path)) continue;
    seen.add(item.path);
    out.push(item);
  }
  return out;
}

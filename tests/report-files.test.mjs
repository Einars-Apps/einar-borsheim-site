import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  GENERATED_REPORT_NAME,
  REPORT_PDF_MAX_BYTES,
  formatFileSize,
  reportDisplayName,
  reportPdfProblem,
  reportStoragePath,
  safeReportPdfName,
  uniqueReportPdfName,
} from "../www/js/report-files.js";

test("filnavn til rapport følger Storage-regelen og rører ikke den genererte PDF-en", () => {
  assert.equal(safeReportPdfName("FDV rapport.pdf"), "FDV-rapport.pdf");
  assert.equal(safeReportPdfName("Årsrapport øst.pdf"), "Arsrapport-ost.pdf");
  assert.equal(safeReportPdfName("sluttrapport.pdf"), "ferdig-rapport.pdf");
  assert.equal(safeReportPdfName(""), "ferdig-rapport.pdf");
  assert.match(safeReportPdfName("rapport (1).pdf"), /^[A-Za-z0-9_.-]+\.pdf$/);
  assert.equal(uniqueReportPdfName("FDV.pdf", ["FDV.pdf"]), "FDV-2.pdf");
  assert.equal(uniqueReportPdfName("sluttrapport.pdf", ["ferdig-rapport.pdf"]), "ferdig-rapport-2.pdf");
  assert.equal(reportStoragePath("abc", "FDV.pdf"), "projects/abc/rapport/FDV.pdf");
  assert.equal(reportDisplayName(GENERATED_REPORT_NAME), "Sluttrapport (laget i appen)");
});

test("bare PDF under 25 MB godtas", () => {
  assert.equal(reportPdfProblem({ name: "rapport.pdf", type: "application/pdf", size: 1024 }), "");
  assert.equal(reportPdfProblem({ name: "rapport.PDF", type: "", size: 100 }), "");
  assert.match(reportPdfProblem({ name: "bilde.jpg", type: "image/jpeg", size: 100 }), /PDF/);
  assert.match(reportPdfProblem({ name: "stor.pdf", type: "application/pdf", size: REPORT_PDF_MAX_BYTES + 1 }), /25 MB/);
  assert.equal(formatFileSize(5 * 1024 * 1024), "5,0 MB");
  assert.equal(formatFileSize(800), "800 B");
});

test("admin og kundeportalen har opplasting og åpning av ferdig rapport", () => {
  const app = readFileSync("www/app.js", "utf8");
  const portal = readFileSync("kunde/kunde.js", "utf8");
  const report = app.slice(app.indexOf("async function listReportPdfs"), app.indexOf("function mountTemplates"));
  assert.match(report, /Last opp ferdig rapport \(PDF\)/);
  assert.match(report, /application\/pdf/);
  assert.match(report, /listAll/);
  assert.match(report, /Slette rapporten/);
  assert.match(report, /Åpne FDV-nedlasting for kunden/);
  const paint = portal.slice(portal.indexOf("function paintFdv"), portal.indexOf("function paintAllocation"));
  assert.match(paint, /listAll/);
  assert.match(paint, /getDownloadURL/);
  assert.match(paint, /renderFdvWait/);
  assert.match(paint, /fdvDownloadOpen/);
});

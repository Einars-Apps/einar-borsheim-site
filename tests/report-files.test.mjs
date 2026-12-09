import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  GENERATED_REPORT_NAME,
  REPORT_PDF_MAX_BYTES,
  formatFileSize,
  portalReportSources,
  reportDisplayName,
  reportFileRecord,
  reportFilesFromListing,
  reportFilesMissing,
  reportPdfProblem,
  reportStoragePath,
  safeReportPdfName,
  uniqueReportPdfName,
  withReportFile,
  withoutReportFile,
} from "../www/js/report-files.js";
import { FDV_FETCH_ERROR } from "../www/js/fdv.js";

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

test("opplastet rapport lagres på prosjektet og portalen henter filen direkte", () => {
  const path = "projects/n1D1CWW08ByGugy92M3W/rapport/FDV_Skogvollveien_17A.pdf";
  const record = reportFileRecord({ path, uploadedAt: "2026-05-01T10:00:00.000Z" });
  assert.equal(record.name, "FDV_Skogvollveien_17A.pdf");
  assert.equal(record.contentType, "application/pdf");
  assert.equal(reportFileRecord({ path: "projects/p1/media/a.jpg" }), null);
  assert.equal(reportFilesMissing({}), true);
  assert.equal(reportFilesMissing({ reportFiles: [] }), false);
  const listed = reportFilesFromListing("n1D1CWW08ByGugy92M3W", [{
    name: "FDV_Skogvollveien_17A.pdf",
    path,
    updated: "2026-05-01T10:00:00.000Z",
  }]);
  assert.equal(listed[0].path, path);
  const kept = withReportFile(listed, reportFileRecord({
    path: "projects/n1D1CWW08ByGugy92M3W/rapport/sluttrapport.pdf",
  }));
  assert.equal(kept.length, 2);
  assert.equal(withoutReportFile(kept, path).length, 1);
  const sources = portalReportSources({
    id: "n1D1CWW08ByGugy92M3W",
    reportFiles: listed,
    pdfPath: "projects/n1D1CWW08ByGugy92M3W/rapport/sluttrapport.pdf",
  }, "n1D1CWW08ByGugy92M3W");
  assert.deepEqual(sources.map((item) => item.name), ["FDV_Skogvollveien_17A.pdf", "sluttrapport.pdf"]);
  assert.equal(portalReportSources({
    reportFiles: listed,
    pdfPath: "projects/annet/rapport/hemmelig.pdf",
  }, "n1D1CWW08ByGugy92M3W").some((item) => item.path.includes("annet")), false);

  const firestore = readFileSync("firestore.rules", "utf8");
  const projectRule = firestore.slice(firestore.indexOf("match /projects/{projectId} {"), firestore.indexOf("match /access/{uid}"));
  assert.match(projectRule, /allow read: if isAdmin\(\) \|\| hasAccess\(projectId\)/);
  assert.match(projectRule, /allow create, update, delete: if isAdmin\(\)/);
  const storage = readFileSync("storage.rules", "utf8");
  const rapport = storage.slice(storage.indexOf("match /projects/{projectId}/rapport/"), storage.indexOf("match /projects/{projectId}/hms/"));
  assert.match(rapport, /allow read: if isAdmin\(\) \|\| \(hasAccess\(projectId\) && fdvReleased\(projectId\)\)/);
});

test("admin og kundeportalen har opplasting og åpning av ferdig rapport", () => {
  const app = readFileSync("www/app.js", "utf8");
  const portal = readFileSync("kunde/kunde.js", "utf8");
  const report = app.slice(app.indexOf("async function listReportPdfs"), app.indexOf("function mountTemplates"));
  assert.match(report, /Last opp ferdig rapport \(PDF\)/);
  assert.match(report, /application\/pdf/);
  assert.match(report, /listAll/);
  assert.match(report, /arrayUnion/);
  assert.match(report, /backfillReportFiles/);
  assert.match(report, /reportFilesMissing/);
  assert.match(report, /Slette rapporten/);
  assert.match(report, /withoutReportFile/);
  assert.match(report, /Åpne FDV-nedlasting for kunden/);
  const paint = portal.slice(portal.indexOf("function paintFdv"), portal.indexOf("function paintAllocation"));
  assert.match(paint, /listAll/);
  assert.match(paint, /getDownloadURL/);
  assert.match(paint, /portalReportSources/);
  assert.match(paint, /renderFdvWait/);
  assert.match(paint, /fdvDownloadOpen/);
  assert.match(paint, /FDV_FETCH_ERROR/);
  assert.equal(FDV_FETCH_ERROR, "Kunne ikke hente FDV-rapporten akkurat nå");
  const afterOpen = paint.slice(paint.indexOf("portalReportSources"));
  assert.equal(afterOpen.includes("renderFdvWait"), false);
});

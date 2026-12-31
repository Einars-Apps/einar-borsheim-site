import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_FDV_MAINTENANCE, fdvMaintenanceText, previewWatermarkText, reportDetailSections, zipPhotoFileName, workDateRange, orderedWorkPhotos } from "../www/js/work-report.js";
import { fdvPhotosForReport } from "../www/js/photos.js";
import { zipStore } from "../www/js/zip.js";

test("forhåndsvisningen merkes bare med Forhåndsvisning", () => {
  assert.equal(previewWatermarkText(), "Forhåndsvisning");
  const portalPreview = readFileSync("kunde/kunde.js", "utf8");
  assert.match(portalPreview, /work-preview-mark/);
  assert.match(portalPreview, /if \(!slot \|\| workReportOpen\(\)\) return;/);
  const previewCss = readFileSync("kunde/kunde.css", "utf8");
  assert.match(previewCss, /\.work-preview-mark/);
  assert.match(previewCss, /text-shadow:/);
  assert.match(previewCss, /-webkit-text-stroke:/);
  assert.match(portalPreview, /strokeText\(label, x, y\)/);
  assert.match(portalPreview, /1 · Arbeidsrapport/);
  assert.match(portalPreview, /2 · FDV/);
  assert.equal(previewWatermarkText("Kari"), "Forhåndsvisning");
});

test("arbeidsrapporten tar bilder som ikke er slettet, og FDV tar merkede når noen er merket", () => {
  const photos = [{ id: "a", fdv: false }, { id: "b", fdv: true }, { id: "c" }];
  assert.deepEqual(fdvPhotosForReport(photos).map((photo) => photo.id), ["b"]);
  assert.deepEqual(fdvPhotosForReport([{ id: "a" }, { id: "c" }]).map((photo) => photo.id), ["a", "c"]);
  const app = readFileSync("www/app.js", "utf8");
  const collect = app.slice(app.indexOf("async function collectAdminWorkPhotos"), app.indexOf("async function loadAdminPhotoBlob"));
  assert.match(collect, /isTrashedPhoto\(data\) \|\| !data\.url/);
  assert.equal(collect.includes("approved === false"), false);
  assert.equal(collect.includes("approvedWorkPhoto"), false);
  assert.match(app, /fdvPhotosForReport\(reportShots\)/);
  assert.match(app, /isTrashedPhoto\(photo\)\) continue/);
  const photoView = readFileSync("www/js/photo-view.js", "utf8");
  assert.match(photoView, /button\("FDV"/);
  assert.equal(photoView.includes("Ta med i FDV"), false);
  assert.match(photoView, /is-fdv/);
  assert.match(app, /Trykk FDV på bildene som skal med i FDV-rapporten\. Er ingen merket, tas alle bilder med\./);
});

test("løsning og produkter kommer før arbeid utført, og tomme felt blir borte", () => {
  assert.deepEqual(reportDetailSections({
    reportSolution: " Drenering langs grunnmur. ",
    reportProducts: "Drensrør 113 mm\nFiberduk",
    reportText: "Grøfta ble fylt igjen.",
  }).map((section) => section.title), ["Løsning", "Viktige produkter", "Arbeid utført"]);
  assert.deepEqual(reportDetailSections({ reportText: "Bare arbeid." }).map((section) => section.title), ["Arbeid utført"]);
  assert.deepEqual(reportDetailSections({ reportSolution: "  ", reportProducts: "" }), []);
  const app = readFileSync("www/app.js", "utf8");
  const report = app.slice(app.indexOf("function mountReport"), app.indexOf("function paintReportFdv"));
  assert.match(report, /field\("Løsning", solution\)/);
  assert.match(report, /field\("Viktige produkter", products\)/);
  assert.match(report, /reportSolution: solution\.value/);
  assert.match(report, /reportProducts: products\.value/);
  const pdf = readFileSync("www/js/pdf.js", "utf8");
  assert.match(pdf, /reportDetailSections/);
  const portal = readFileSync("kunde/kunde.js", "utf8");
  assert.match(portal, /reportDetailSections/);
});

test("FDV får standard vedlikehold til Einar lagrer sin egen tekst", () => {
  assert.match(DEFAULT_FDV_MAINTENANCE, /Sjekk og tøm sandfang 1–2 ganger i året/);
  assert.match(DEFAULT_FDV_MAINTENANCE, /Spyl drensledningen ved behov/);
  assert.match(DEFAULT_FDV_MAINTENANCE, /Hold takrenner og nedløp rene/);
  assert.equal(fdvMaintenanceText({}), DEFAULT_FDV_MAINTENANCE);
  assert.equal(fdvMaintenanceText({ fdvMaintenance: "  " }), "");
  assert.equal(fdvMaintenanceText({ fdvMaintenance: "Sjekk kummen." }), "Sjekk kummen.");
  const app = readFileSync("www/app.js", "utf8");
  const report = app.slice(app.indexOf("function mountReport"), app.indexOf("function paintReportFdv"));
  assert.match(report, /Beskriv bare det som er utført\. Hva som skulle gjøres står i tilbudet\/avtalen\./);
  assert.match(report, /field\("Anbefalt vedlikehold", maintenance\)/);
  assert.match(report, /el\("h2", \{ class: "h-app" \}, "Arbeidsrapport"\)/);
  assert.match(report, /el\("h2", \{ class: "h-app" \}, "FDV"\)/);
  assert.match(report, /fdvMaintenance: maintenance\.value/);
  const pdf = readFileSync("www/js/pdf.js", "utf8");
  const fdv = pdf.slice(pdf.indexOf("export async function generatePdfBlob"), pdf.indexOf("export async function generateWorkReportPdf"));
  const work = pdf.slice(pdf.indexOf("export async function generateWorkReportPdf"));
  assert.match(work, /Arbeidet ble utført i henhold til tilbud\/avtale\./);
  assert.equal(work.includes("project.description"), false);
  assert.equal(/offer|costLines|planned/.test(work), false);
  assert.match(fdv, /Anbefalt vedlikehold/);
  assert.match(fdv, /Ved tegn på problemer/);
  assert.equal(fdv.includes("Løsning"), false);
  assert.equal(fdv.includes("Arbeid utført"), false);
  assert.equal(fdv.includes("Viktige produkter"), false);
  assert.equal(fdv.includes("reportDetailSections"), false);
  assert.equal(work.includes("Anbefalt vedlikehold"), false);
  assert.match(work, /Avsluttet:/);
  const portal = readFileSync("kunde/kunde.js", "utf8");
  assert.match(portal, /Anbefalt vedlikehold/);
  const docsBlock = portal.slice(portal.indexOf("const workReport"), portal.indexOf('id: "seksjon-bilder"'));
  const workBlock = docsBlock.slice(docsBlock.indexOf("Arbeidsrapport"), docsBlock.indexOf("FDV – forvaltning"));
  const fdvBlock = docsBlock.slice(docsBlock.indexOf("FDV – forvaltning"));
  assert.equal(workBlock.includes("Anbefalt vedlikehold"), false);
  assert.equal(workBlock.includes("fdv-photos"), false);
  assert.equal(fdvBlock.includes("Last ned arbeidsrapport"), false);
  assert.equal(fdvBlock.includes("work-report-preview"), false);
});

test("zip-navn bruker dato, klokkeslett og løpenummer", () => {
  const photo = { takenAt: "2026-12-16T13:05:00.000Z", url: "https://example.com/bilde.jpg" };
  assert.equal(zipPhotoFileName(photo, 0), "2026-12-16_1405_01.jpg");
  assert.equal(zipPhotoFileName({ url: "https://example.com/a.png" }, 9), "uten-dato_10.png");
});

test("arbeidsrapporten tar bildene eldst først og sier perioden", () => {
  const photos = orderedWorkPhotos([
    { id: "b", url: "https://example.com/b.jpg", takenAt: "2026-12-20T10:00:00.000Z" },
    { id: "a", url: "https://example.com/a.jpg", takenAt: "2026-12-16T10:00:00.000Z" },
    { id: "c", caption: "uten lenke" },
  ]);
  assert.deepEqual(photos.map((photo) => photo.id), ["a", "b"]);
  assert.equal(workDateRange(photos), "16.12.2026 – 20.12.2026");
});

test("zip-filen starter med PK og inneholder filnavnet", () => {
  const bytes = zipStore([{ name: "2026-12-16_1405_01.jpg", bytes: new Uint8Array([1, 2, 3]) }]);
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
  assert.match(new TextDecoder().decode(bytes), /2026-12-16_1405_01\.jpg/);
});

test("portalen og rapportskjermen har arbeidsrapporten ved siden av FDV", () => {
  const portal = readFileSync("kunde/kunde.js", "utf8");
  const docs = portal.slice(portal.indexOf("const workReport"), portal.indexOf('id: "seksjon-bilder"'));
  assert.match(docs, /Arbeidsrapport/);
  assert.match(docs, /FDV – forvaltning, drift og vedlikehold/);
  assert.match(readFileSync("www/js/demo.js", "utf8"), /Du får to dokumenter fra jobben/);
  assert.equal(docs.indexOf("Arbeidsrapport") < docs.indexOf("FDV – forvaltning, drift og vedlikehold"), true);
  assert.match(docs, /fdv-photos/);
  assert.match(docs, /Last ned arbeidsrapport \(PDF\)/);
  assert.match(docs, /Last ned alle bilder \(zip\)/);
  assert.match(portal, /fdvDownloadOpen\(\{ project, payments \}\)/);
  assert.match(docs, /Den ferdige arbeidsrapporten med alle bilder kan lastes ned når jobben er avsluttet\./);
  assert.match(portal, /Arbeidsrapport – forhåndsvisning/);
  assert.match(portal, /Du får den ferdige rapporten i full kvalitet når prosjektet er avsluttet\./);
  assert.equal(docs.includes("ikke betalt"), false);
  assert.equal(docs.includes("betalt"), false);
  assert.match(portal, /previewWatermarkText/);
  assert.match(portal, /photo\.thumbUrl/);
  const storage = readFileSync("storage.rules", "utf8");
  assert.match(storage, /fileName\.matches\('thumb-\.\*'\) \|\| fdvReleased\(projectId\)/);
  assert.match(storage, /customerPhotoRead\(projectId, fileName\)/);
  assert.match(portal, /collectSharedPhotos/);
  assert.match(portal, /portalSectionVisible\(project, "bilder"\)/);
  const app = readFileSync("www/app.js", "utf8");
  const report = app.slice(app.indexOf("function mountReport"), app.indexOf("function paintReportFdv"));
  assert.match(report, /Arbeidsrapport med bilder \(PDF\)/);
  assert.match(report, /Last ned alle bilder \(zip\)/);
  assert.match(report, /downloadAdminWorkReport/);
  assert.match(app, /deliverPdf\(result\.blob, result\.filename\)/);
  const kunde = readFileSync("kunde/index.html", "utf8");
  assert.match(kunde, /jspdf\.umd\.min\.js/);
  assert.match(kunde, /kunde\.js\?v=20270113/);
  const www = readFileSync("www/index.html", "utf8");
  assert.match(www, /app\.js\?v=20270113/);
  assert.match(www, /app\.css\?v=20270105/);
});

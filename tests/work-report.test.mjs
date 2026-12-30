import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { previewWatermarkText, zipPhotoFileName, workDateRange, orderedWorkPhotos } from "../www/js/work-report.js";
import { approvedWorkPhoto, fdvPhotosForReport } from "../www/js/photos.js";
import { zipStore } from "../www/js/zip.js";

test("forhåndsvisningen merkes bare med Forhåndsvisning", () => {
  assert.equal(previewWatermarkText(), "Forhåndsvisning");
  assert.equal(previewWatermarkText("Kari"), "Forhåndsvisning");
});

test("arbeidsrapporten tar bare godkjente bilder, og FDV tar merkede når noen er merket", () => {
  assert.equal(approvedWorkPhoto({ url: "https://example.com/a.jpg", approved: true }, { approved: true }), true);
  assert.equal(approvedWorkPhoto({ url: "https://example.com/a.jpg", approved: false }, { approved: true }), false);
  assert.equal(approvedWorkPhoto({ url: "https://example.com/a.jpg", approved: true, trashed: true }, { approved: true }), false);
  assert.equal(approvedWorkPhoto({ url: "https://example.com/a.jpg", approved: true }, { approved: false }), false);
  const photos = [{ id: "a", fdv: false }, { id: "b", fdv: true }, { id: "c" }];
  assert.deepEqual(fdvPhotosForReport(photos).map((photo) => photo.id), ["b"]);
  assert.deepEqual(fdvPhotosForReport([{ id: "a" }, { id: "c" }]).map((photo) => photo.id), ["a", "c"]);
  const app = readFileSync("www/app.js", "utf8");
  assert.match(app, /approvedWorkPhoto\(data, itemData\)/);
  assert.match(app, /fdvPhotosForReport\(reportShots\)/);
  assert.match(app, /Ta med i FDV/);
  assert.match(app, /Merk bildene som skal med i FDV/);
  const portal = readFileSync("kunde/kunde.js", "utf8");
  assert.match(portal, /photo\.approved !== false/);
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
  const docs = portal.slice(portal.indexOf("seksjon-dokumentasjon"), portal.indexOf("seksjon-bilder"));
  assert.match(docs, /Arbeidsrapport med bilder/);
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
  assert.match(kunde, /kunde\.js\?v=20270102/);
  const www = readFileSync("www/index.html", "utf8");
  assert.match(www, /app\.js\?v=20270101/);
});

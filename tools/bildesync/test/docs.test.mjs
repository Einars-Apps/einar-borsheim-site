import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  archiveFileName,
  documentArea,
  documentFileName,
  needsDownload,
  selectDocuments,
  stripUploadPrefix,
} from "../src/docs.js";
import { placeDownloadedFile } from "../src/files.js";

test("opplastingsprefiks tas bort bare når resten er et filnavn", () => {
  assert.equal(stripUploadPrefix("1792179530782-0-Tilbud.pdf"), "Tilbud.pdf");
  assert.equal(stripUploadPrefix("1792179530782-0-.pdf"), "1792179530782-0-.pdf");
  assert.equal(stripUploadPrefix("Tilbud.pdf"), "Tilbud.pdf");
  assert.equal(documentFileName("Sikkerhetsvurdering.pdf", "projects/p1/hms/d1/Sikkerhetsvurdering.pdf"), "Sikkerhetsvurdering.pdf");
  assert.equal(documentFileName("", "projects/p1/documents/1792179530782-0-Plan: a.pdf"), "Plan a.pdf");
  assert.equal(documentFileName("Tilbud", "projects/p1/documents/1792179530782-0-Tilbud.pdf"), "Tilbud.pdf");
});

test("dokumenter, HMS og rapporter får hver sin mappe", () => {
  assert.equal(documentArea("projects/p1/documents/1792179530782-0-Tilbud.pdf"), "Dokumenter");
  assert.equal(documentArea("projects/p1/hms/doc1/Plan.pdf"), "Dokumenter/HMS");
  assert.equal(documentArea("projects/p1/rapport/sluttrapport.pdf"), "Dokumenter/Rapport");
  assert.equal(documentArea("projects/p1/rapport/notat.txt"), "");
  assert.equal(documentArea("projects/p1/media/a.jpg"), "");
  const chosen = selectDocuments({
    meta: [
      { name: "Tilbud.pdf", storagePath: "projects/p1/documents/1792179530782-0-Tilbud.pdf", approved: false },
      { name: "Gammel.pdf", storagePath: "projects/p1/hms/doc1/Gammel.pdf", trashed: true },
      { name: "Plan.pdf", storagePath: "projects/p1/hms/doc2/Plan.pdf", trashed: false },
    ],
    objects: [
      { name: "projects/p1/documents/1792179530782-0-Tilbud.pdf", generation: "1", updated: "2026-05-01T08:00:00.000Z" },
      { name: "projects/p1/hms/doc1/Gammel.pdf", generation: "2" },
      { name: "projects/p1/hms/doc2/Plan.pdf", generation: "3" },
      { name: "projects/p1/documents/1792179530782-1-Løs.pdf", generation: "4" },
      { name: "projects/p1/rapport/FDV.pdf", generation: "5", updated: "2026-05-01T08:30:45.000Z" },
      { name: "projects/p1/rapport/notat.txt", generation: "6" },
    ],
  });
  const byPath = new Map(chosen.map((item) => [item.storagePath, item]));
  assert.equal(byPath.get("projects/p1/documents/1792179530782-0-Tilbud.pdf").name, "Tilbud.pdf");
  assert.equal(byPath.get("projects/p1/documents/1792179530782-0-Tilbud.pdf").area, "Dokumenter");
  assert.equal(byPath.get("projects/p1/documents/1792179530782-0-Tilbud.pdf").generation, "1");
  assert.equal(byPath.has("projects/p1/hms/doc1/Gammel.pdf"), false);
  assert.equal(byPath.get("projects/p1/hms/doc2/Plan.pdf").area, "Dokumenter/HMS");
  assert.equal(byPath.get("projects/p1/documents/1792179530782-1-Løs.pdf").name, "Løs.pdf");
  assert.equal(byPath.get("projects/p1/rapport/FDV.pdf").area, "Dokumenter/Rapport");
  assert.equal(byPath.has("projects/p1/rapport/notat.txt"), false);
});

test("ny generasjon lastes ned på nytt, samme generasjon hoppes over", () => {
  const stored = { generation: "5", updated: "2026-05-01T08:30:45.000Z", localName: "FDV.pdf" };
  assert.equal(needsDownload(null, { generation: "5" }), true);
  assert.equal(needsDownload(stored, { generation: "5", updated: "2026-06-01T00:00:00.000Z" }), false);
  assert.equal(needsDownload(stored, { generation: "6", updated: "2026-05-01T08:30:45.000Z" }), true);
  assert.equal(needsDownload({ updated: "2026-05-01T08:00:00.000Z" }, { updated: "2026-05-02T08:00:00.000Z" }), true);
  assert.equal(archiveFileName("FDV.pdf", "2026-01-15T23:30:00.000Z"), "FDV (gammel 2026-01-16).pdf");
});

test("gammel versjon får nytt navn og blir liggende", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "bildesync-doc-"));
  const previous = path.join(dir, "FDV.pdf");
  writeFileSync(previous, "gammel");
  const temp = path.join(dir, ".1.nedlasting");
  writeFileSync(temp, "ny");
  const placed = placeDownloadedFile({
    dir,
    tempPath: temp,
    displayName: "FDV.pdf",
    storagePath: "projects/p1/rapport/FDV.pdf",
    previousName: "FDV.pdf",
    previousUpdated: "2026-05-01T08:30:45.000Z",
  });
  assert.equal(placed.fileName, "FDV.pdf");
  assert.equal(placed.archived, "FDV (gammel 2026-05-01).pdf");
  assert.equal(readFileSync(path.join(dir, "FDV.pdf"), "utf8"), "ny");
  assert.equal(readFileSync(path.join(dir, placed.archived), "utf8"), "gammel");
  const againTemp = path.join(dir, ".2.nedlasting");
  writeFileSync(againTemp, "nyere");
  const again = placeDownloadedFile({
    dir,
    tempPath: againTemp,
    displayName: "FDV.pdf",
    storagePath: "projects/p1/rapport/FDV.pdf",
    previousName: "FDV.pdf",
    previousUpdated: "2026-05-01T08:30:45.000Z",
  });
  assert.equal(again.archived, "FDV (gammel 2026-05-01)_2.pdf");
  assert.equal(readFileSync(path.join(dir, placed.archived), "utf8"), "gammel");
  assert.equal(readFileSync(path.join(dir, again.archived), "utf8"), "ny");
  assert.equal(readFileSync(path.join(dir, "FDV.pdf"), "utf8"), "nyere");
});

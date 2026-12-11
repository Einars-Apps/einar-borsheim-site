import test from "node:test";
import assert from "node:assert/strict";
import {
  isDemoProject,
  extensionOf,
  fileStamp,
  originalStoragePath,
  planPhoto,
  projectIdFromPhotoPath,
  safeFolderName,
  slug,
  withCollision,
} from "../src/names.js";

const oslo = new Date("2026-05-01T08:30:45.000Z");

test("eksempelprosjekt synkes ikke", () => {
  assert.equal(isDemoProject({ isDemo: true }), true);
  assert.equal(isDemoProject({ isDemo: false }), false);
  assert.equal(isDemoProject({}), false);
});

test("slug og prosjektmappe tåler norske tegn og windows-tegn", () => {
  assert.equal(slug("Grøft ved åsen"), "groft-ved-asen");
  assert.equal(slug("  "), "bilde");
  assert.equal(safeFolderName("Hagen: øst/vest", "abc"), "Hagen øst vest");
  assert.equal(safeFolderName("   ", "prosjekt-1"), "prosjekt-1");
  assert.equal(safeFolderName("Punktum.", "id"), "Punktum");
});

test("filnavn bruker Oslo-tid, bildetekst og unngår kollisjon", () => {
  assert.equal(fileStamp(oslo), "2026-05-01_103045");
  assert.equal(fileStamp(new Date("2026-01-15T23:30:00.000Z")), "2026-01-16_003000");
  const reserved = new Set(["2026-05-01_103045_groft.jpg"]);
  const plan = planPhoto({
    photo: {
      caption: "Grøft",
      storagePath: "projects/p1/media/IMG_1.jpg",
      takenAt: { seconds: Math.floor(oslo.getTime() / 1000), nanoseconds: 0 },
    },
    docPath: "projects/p1/items/item/photos/ph1",
    projectName: "Hagen",
    projectId: "p1",
    reserved,
  });
  assert.equal(plan.folder, "Hagen");
  assert.equal(plan.area, "Bilder");
  assert.equal(plan.fileName, "2026-05-01_103045_groft_2.jpg");
  assert.equal(plan.storagePath, "projects/p1/media/IMG_1.jpg");
  assert.equal(withCollision("a.jpg", new Set()), "a.jpg");
});

test("papirkurv og miniatyr hoppes over, originalfil brukes", () => {
  assert.equal(planPhoto({
    photo: { trashed: true, storagePath: "projects/p1/media/a.jpg" },
    projectName: "Hagen",
    projectId: "p1",
    reserved: new Set(),
  }).skip, "papirkurv");
  assert.equal(originalStoragePath({
    storagePath: "projects/p1/media/thumb-a.jpg",
    url: "https://firebasestorage.googleapis.com/v0/b/bucket/o/projects%2Fp1%2Fmedia%2Fa.jpg?alt=media",
  }), "projects/p1/media/a.jpg");
  assert.equal(originalStoragePath({
    storagePath: "projects/p1/media/thumb-a.jpg",
  }), "projects/p1/media/a.jpg");
  assert.equal(extensionOf("projects/p1/media/a.HEIC"), ".heic");
  assert.equal(projectIdFromPhotoPath("projects/p9/photos/old"), "p9");
  assert.equal(projectIdFromPhotoPath("projects/p9/items/i1/photos/new"), "p9");
  assert.equal(projectIdFromPhotoPath("projects/p9/documents/x"), "");
});

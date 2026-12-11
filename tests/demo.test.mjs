import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  DEMO_BANNER,
  DEMO_FDV_NOTE,
  DEMO_GUIDE_TITLE,
  DEMO_SECTION_NOTES,
  reviewByline,
} from "../www/js/demo.js";

test("vurderingen viser bare fornavn, postnr og kommune", () => {
  assert.equal(reviewByline({
    reviewer: {
      firstName: "Kari",
      surname: "Nordmann",
      street: "Skogvollveien 17",
      postnr: "1386",
      kommune: "Asker",
    },
  }), "Kari, 1386 Asker");
  assert.equal(reviewByline({ reviewer: { firstName: "Ola" } }), "Ola");
  assert.equal(reviewByline({}), "");
  assert.equal(DEMO_BANNER.includes("eksempelprosjekt"), true);
  assert.equal(DEMO_SECTION_NOTES.kostnad.includes("Rund sum"), true);
  assert.equal(DEMO_SECTION_NOTES.meldinger, "Låst i eksempelprosjektet.");
  assert.equal(DEMO_SECTION_NOTES.grunnlag, DEMO_SECTION_NOTES.meldinger);
  assert.equal(DEMO_SECTION_NOTES.foresporsler, DEMO_SECTION_NOTES.meldinger);
  assert.match(DEMO_FDV_NOTE, /eksempelrapport/);
  assert.equal(DEMO_GUIDE_TITLE, "Slik leser du denne siden");
});

test("eksempelprosjektet er lesemodus, og reglene stopper bare kundens skriving", () => {
  const portal = readFileSync("kunde/kunde.js", "utf8");
  assert.match(portal, /const demo = \(\) => project\?\.isDemo === true/);
  assert.match(portal, /DEMO_BANNER/);
  assert.match(portal, /DEMO_GUIDE_TITLE/);
  assert.match(portal, /Slik kan en vurdering se ut/);
  assert.match(portal, /reviewByline\(item\)/);
  assert.match(portal, /applyPortalPreviewLock\(\(previewMode \|\| demo\(\)\) \? viewProject : null\)/);
  assert.match(portal, /if \(previewMode \|\| demo\(\)\) applyPortalPreviewLock\(slot\)/);
  assert.equal(portal.includes("if (previewMode) return;"), false);
  assert.match(portal, /DEMO_FDV_NOTE/);

  const app = readFileSync("www/app.js", "utf8");
  assert.equal(app.split('pill("Eksempel")').length - 1, 2);
  assert.match(app, /source\.isDemo === true \? false : isPublic\.checked/);
  assert.match(app, /project\?\.isDemo !== true/);

  const firestore = readFileSync("firestore.rules", "utf8");
  const storage = readFileSync("storage.rules", "utf8");
  assert.equal(firestore.split("notDemo(").length - 1, 11);
  assert.equal(storage.split("notDemo(").length - 1, 4);
  const access = firestore.slice(firestore.indexOf("match /access/{uid}"), firestore.indexOf("match /photos/{photoId}"));
  assert.equal(access.includes("notDemo"), false);
  assert.match(access, /allow create: if request\.auth != null/);
  const reads = firestore.slice(firestore.indexOf("match /projects/{projectId} {"), firestore.indexOf("match /access/{uid}"));
  assert.equal(reads.includes("notDemo"), false);
  assert.match(storage, /allow read: if isAdmin\(\) \|\| hasAccess\(projectId\) \|\| isPublic\(projectId\)/);
  assert.match(storage, /allow create: if \(isAdmin\(\) \|\| \(hasAccess\(projectId\) && notDemo\(projectId\)\)\) && isImage\(\)/);
});

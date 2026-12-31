import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  DEMO_BANNER,
  DEMO_FDV_NOTE,
  DEMO_WORK_TEXT,
  portalReportText,
  DEMO_GUIDE_TITLE,
  DEMO_SECTION_NOTES,
  reviewByline,
} from "../www/js/demo.js";
import { fdvDownloadOpen } from "../www/js/fdv.js";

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
  assert.equal(/testprosjekt/i.test(readFileSync("www/js/demo.js", "utf8")), false);
  assert.equal(/testprosjekt/i.test(readFileSync("kunde/kunde.js", "utf8")), false);
  assert.equal(DEMO_SECTION_NOTES.kostnad.includes("Rund sum"), true);
  assert.equal(DEMO_FDV_NOTE, "Her kan du laste ned FDV-rapporten som eksempel. I et ekte prosjekt er den låst til jobben er meldt ferdig og sluttoppgjøret er på plass.");
  assert.equal(DEMO_WORK_TEXT, "Det ble drenert langs grunnmuren med singel, fiberduk, 10 cm XPS og grunnmursplast. Takvannet ble lagt i tette rør i egen grøft.");
  assert.equal(DEMO_WORK_TEXT.includes("FDV"), false);
  assert.equal(DEMO_WORK_TEXT.includes("Eksempel:"), false);
  assert.equal(portalReportText({ isDemo: true, reportText: "I et ekte prosjekt er FDV-rapporten låst." }), DEMO_WORK_TEXT);
  assert.equal(portalReportText({ reportText: "Det ble gravd." }), "Det ble gravd.");
  assert.equal(DEMO_SECTION_NOTES.dokumentasjon.includes("låst"), false);
  assert.equal(DEMO_SECTION_NOTES.arbeid.includes("FDV"), false);
  assert.match(readFileSync("www/app.js", "utf8"), /portalReportText\(data\)/);
  assert.match(readFileSync("kunde/kunde.js", "utf8"), /portalReportText\(project\)/);
  assert.match(DEMO_SECTION_NOTES.meldinger, /sende meldinger direkte til meg/);
  assert.match(DEMO_SECTION_NOTES.meldinger, /Låst i eksempelprosjektet\.$/);
  assert.match(DEMO_SECTION_NOTES.foresporsler, /be om endringer eller tillegg/);
  assert.match(DEMO_SECTION_NOTES.grunnlag, /laste opp tegninger og dokumenter/);
  assert.match(DEMO_SECTION_NOTES.kommentar, /kommentar under bildet/);
  assert.equal(DEMO_GUIDE_TITLE, "Slik leser du denne siden");
  const portal = readFileSync("kunde/kunde.js", "utf8");
  for (const key of [
    "prosjekt", "kostnad", "tillegg", "tilbud", "tilbudNotat", "endringer", "avvik",
    "betalinger", "prisoppsummering", "fordeling", "bilder", "bildesteg", "hms", "dokumentasjon", "arbeid",
    "dokumenter", "grunnlag", "meldinger", "foresporsler", "kommentar", "vurdering",
  ]) {
    assert.equal(typeof DEMO_SECTION_NOTES[key], "string");
    assert.equal(DEMO_SECTION_NOTES[key].includes("testprosjekt"), false);
    assert.match(portal, new RegExp(`DEMO_SECTION_NOTES\\.${key}\\b`));
  }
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
  assert.equal(app.split('pill("Eksempel")').length - 1, 3);
  assert.match(app, /first\.isDemo === true \? pill\("Eksempel"\)/);
  const rate = portal.slice(portal.indexOf('id: "seksjon-vurdering"'), portal.indexOf("function demoReviewCard"));
  assert.match(rate, /!finished && !demo\(\)/);
  assert.match(rate, /item\.reviewer/);
  assert.match(rate, /ratingForm\(\)/);
  const paint = portal.slice(portal.indexOf("function demoFdvLead"), portal.indexOf("function paintAllocation"));
  assert.equal(paint.includes("isCompleted"), false);
  assert.match(paint, /fdvDownloadOpen/);
  assert.equal(fdvDownloadOpen({
    project: { status: "aktiv", isDemo: true, fdvUnlocked: true },
    payments: [],
  }), true);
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
  assert.match(storage, /allow read: if isAdmin\(\) \|\| isPublic\(projectId\) \|\| customerPhotoRead\(projectId, fileName\)/);
  assert.match(storage, /allow create: if \(isAdmin\(\) \|\| \(hasAccess\(projectId\) && notDemo\(projectId\)\)\) && isImage\(\)/);
});

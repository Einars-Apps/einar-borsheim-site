import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  downloadViewText,
  fdvDownloadKey,
  hmsDownloadKey,
  isDemoPortal,
  portalOpenText,
  postViewText,
  referrerBreakdownText,
  referrerCategory,
  shouldCountPortalViews,
  viewClock,
} from "../www/js/post-views.js";

test("visning telles for eksempelprosjektet, men ikke for forhåndsvisning eller admin", () => {
  assert.equal(shouldCountPortalViews({ projectId: "vanlig" }), true);
  assert.equal(shouldCountPortalViews({ preview: true, projectId: "vanlig" }), false);
  assert.equal(shouldCountPortalViews({ preview: true, projectId: "pDkMoUGKZ7bGa6iTTD3X" }), false);
  assert.equal(shouldCountPortalViews({ projectId: "pDkMoUGKZ7bGa6iTTD3X" }), true);
  assert.equal(isDemoPortal({ isDemo: true, projectId: "annet" }), true);
  assert.equal(isDemoPortal({ projectId: "pDkMoUGKZ7bGa6iTTD3X" }), true);
  assert.equal(isDemoPortal({ projectId: "vanlig" }), false);
  assert.equal(shouldCountPortalViews({ projectId: "vanlig", email: "e.bors@hotmail.com" }), false);
  assert.equal(shouldCountPortalViews({ projectId: "pDkMoUGKZ7bGa6iTTD3X", email: "E.BORS@hotmail.com" }), false);
});

test("besøkskilde er bare nettside eller annet, uten selve adressen", () => {
  assert.equal(referrerCategory(""), "annet");
  assert.equal(referrerCategory("https://einar-borsheim.com/"), "nettsted");
  assert.equal(referrerCategory("https://www.einar-borsheim.com/kontakt"), "nettsted");
  assert.equal(referrerCategory("https://einar-borsheim.com.evil.com/"), "annet");
  assert.equal(referrerCategory("https://google.com/search?q=einar"), "annet");
  assert.equal(referrerCategory("ikke en adresse"), "annet");
  assert.equal(referrerBreakdownText(null), "");
  assert.equal(referrerBreakdownText({
    nettsted: { count: 4 },
    annet: { count: 1 },
  }), "Fra nettsiden 4 ganger · Direkte eller annet 1 gang");
  assert.equal(referrerBreakdownText({ nettsted: { count: 2 } }), "Fra nettsiden 2 ganger");
});

test("Einar ser antall og tidspunkt, eller at innlegget ikke er sett", () => {
  assert.equal(postViewText(null), "Ikke sett av kunden ennå");
  assert.equal(postViewText({ count: 0 }), "Ikke sett av kunden ennå");
  assert.equal(postViewText({ count: 1, lastSeenAt: "2026-12-12T19:14:00.000Z" }), "Sett av kunden 1 gang · sist 12.12. kl. 20:14");
  assert.equal(postViewText({ count: 3, lastSeenAt: "2026-12-12T19:14:00.000Z" }), "Sett av kunden 3 ganger · sist 12.12. kl. 20:14");
  assert.equal(portalOpenText(null), "Portalen er ikke åpnet av kunden ennå");
  assert.equal(portalOpenText({ count: 2, lastOpenedAt: "2026-12-12T19:14:00.000Z" }), "Portalen er åpnet 2 ganger, sist 12.12. kl. 20:14");
  assert.equal(viewClock("2026-01-15T23:30:00.000Z"), "16.01. kl. 00:30");
});

test("nedlasting telles per dokument, med samme unntak", () => {
  assert.equal(fdvDownloadKey("projects/p1/rapport/Sluttrapport.PDF"), "fdv-sluttrapport.pdf");
  assert.equal(fdvDownloadKey("FDV_Skogvollveien_17A.pdf"), "fdv-fdv_skogvollveien_17a.pdf");
  assert.equal(fdvDownloadKey("../hemmelig.pdf"), "fdv-hemmelig.pdf");
  assert.equal(fdvDownloadKey("notat.txt"), "");
  assert.equal(hmsDownloadKey("abc123XYZ"), "abc123XYZ");
  assert.equal(hmsDownloadKey("fdv-rapport.pdf"), "");
  assert.equal(hmsDownloadKey(""), "");
  assert.equal(downloadViewText(null, "FDV"), "FDV ikke lastet ned ennå");
  assert.equal(downloadViewText({ count: 0 }, "HMS"), "HMS ikke lastet ned ennå");
  assert.equal(downloadViewText({ count: 2, lastAt: "2026-12-12T19:14:00.000Z" }, "FDV"), "FDV lastet ned 2 ganger · sist 12.12. kl. 20:14");
  assert.equal(downloadViewText({ count: 1, lastAt: "2026-12-12T19:14:00.000Z" }, "HMS"), "HMS lastet ned 1 gang · sist 12.12. kl. 20:14");
});

test("nedlasting telles bare ved klikk, ikke på låst FDV", () => {
  const portal = readFileSync("kunde/kunde.js", "utf8");
  const paint = portal.slice(portal.indexOf("function paintFdv"), portal.indexOf("function paintAllocation"));
  assert.match(paint, /renderFdvWait\(\)/);
  assert.equal(paint.includes("noteDownload"), false);
  const link = portal.slice(portal.indexOf("function reportLink"), portal.indexOf("function demoFdvLead"));
  assert.match(link, /noteDownload\(fdvDownloadKey/);
  assert.match(link, /addEventListener\("click", note\)/);
  assert.match(portal, /noteDownload\(hmsDownloadKey\(doc\.id\)\)/);
  const hms = readFileSync("www/js/hms-view.js", "utf8");
  assert.match(hms, /onDownload\?\.\(doc\)/);
  assert.match(hms, /download\.addEventListener\("click", count\)/);
  const app = readFileSync("www/app.js", "utf8");
  assert.match(app, /downloadViewText\(view, "FDV"\)/);
  assert.match(app, /downloadViewText\(view, "HMS"\)/);
  assert.match(app, /downloadViewText\(null, "HMS"\)/);
});

test("reglene slipper bare tellerfelt og nøyaktig ett hopp", () => {
  const rules = readFileSync("firestore.rules", "utf8");
  const posts = rules.slice(rules.indexOf("match /postViews/{itemId}"), rules.indexOf("match /portalOpens/{openId}"));
  const opens = rules.slice(rules.indexOf("function portalOpenIdOk"), rules.indexOf("match /downloadViews/{docKey}"));
  const downloads = rules.slice(rules.indexOf("match /downloadViews/{docKey}"), rules.indexOf("match /messages/{messageId}"));
  assert.match(posts, /allow read: if isAdmin\(\)/);
  assert.equal(posts.includes("hasAccess"), false);
  assert.match(posts, /shareCustomer\(projectId\)/);
  assert.match(posts, /keys\(\)\.hasOnly\(\['count', 'firstSeenAt', 'lastSeenAt'\]\)/);
  assert.match(posts, /count == 1/);
  assert.match(posts, /count == resource\.data\.count \+ 1/);
  assert.match(posts, /firstSeenAt == request\.time/);
  assert.match(posts, /lastSeenAt == request\.time/);
  assert.match(posts, /allow delete: if false/);
  assert.match(opens, /portalOpenIdOk\(projectId, openId\)/);
  assert.match(opens, /openId == 'current'/);
  assert.match(opens, /openId == 'nettsted'/);
  assert.match(opens, /openId == 'annet'/);
  assert.match(rules, /projectId == 'pDkMoUGKZ7bGa6iTTD3X'/);
  assert.match(rules, /isDemo', false\) == true/);
  assert.match(opens, /keys\(\)\.hasOnly\(\['count', 'firstOpenedAt', 'lastOpenedAt'\]\)/);
  assert.match(opens, /count == resource\.data\.count \+ 1/);
  assert.match(downloads, /allow read: if isAdmin\(\)/);
  assert.equal(downloads.includes("hasAccess"), false);
  assert.match(downloads, /validDownloadKey\(projectId, docKey\)/);
  assert.match(downloads, /keys\(\)\.hasOnly\(\['count', 'firstAt', 'lastAt'\]\)/);
  assert.match(downloads, /count == 1/);
  assert.match(downloads, /count == resource\.data\.count \+ 1/);
  assert.match(downloads, /firstAt == request\.time/);
  assert.match(downloads, /lastAt == request\.time/);
  assert.match(downloads, /allow delete: if false/);
  assert.match(rules, /docKey\.matches\('\^fdv-\[a-z0-9\]/);
  assert.match(rules, /hmsDocs\/\$\(docKey\)/);
  assert.match(rules, /visibleToCustomer == true/);
  const portal = readFileSync("kunde/kunde.js", "utf8");
  const note = portal.slice(portal.indexOf("function notePortalOpen"), portal.indexOf("function noteDownload"));
  assert.match(note, /referrerCategory\(document\.referrer\)/);
  assert.match(note, /isDemoPortal\(/);
  assert.equal(note.includes("referrer:"), false);
  assert.match(portal, /noteSeenPosts\(seen\)/);
  assert.match(portal, /seenPostIds/);
  assert.match(portal, /increment\(1\)/);
  const app = readFileSync("www/app.js", "utf8");
  assert.match(app, /postViewText\(/);
  assert.match(app, /portalOpenText\(/);
  assert.match(app, /referrerBreakdownText\(/);
});

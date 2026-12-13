import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  portalOpenText,
  postViewText,
  shouldCountPortalViews,
  viewClock,
} from "../www/js/post-views.js";

test("visning telles ikke for forhåndsvisning, eksempel eller admin", () => {
  assert.equal(shouldCountPortalViews({ projectId: "vanlig" }), true);
  assert.equal(shouldCountPortalViews({ preview: true, projectId: "vanlig" }), false);
  assert.equal(shouldCountPortalViews({ isDemo: true, projectId: "vanlig" }), false);
  assert.equal(shouldCountPortalViews({ projectId: "pDkMoUGKZ7bGa6iTTD3X" }), false);
  assert.equal(shouldCountPortalViews({ projectId: "vanlig", email: "e.bors@hotmail.com" }), false);
  assert.equal(shouldCountPortalViews({ projectId: "vanlig", email: "E.BORS@hotmail.com" }), false);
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

test("reglene slipper bare tellerfelt og nøyaktig ett hopp", () => {
  const rules = readFileSync("firestore.rules", "utf8");
  const posts = rules.slice(rules.indexOf("match /postViews/{itemId}"), rules.indexOf("match /portalOpens/{openId}"));
  const opens = rules.slice(rules.indexOf("match /portalOpens/{openId}"), rules.indexOf("match /messages/{messageId}"));
  assert.match(posts, /allow read: if isAdmin\(\)/);
  assert.equal(posts.includes("hasAccess"), false);
  assert.match(posts, /shareCustomer\(projectId\)/);
  assert.match(posts, /keys\(\)\.hasOnly\(\['count', 'firstSeenAt', 'lastSeenAt'\]\)/);
  assert.match(posts, /count == 1/);
  assert.match(posts, /count == resource\.data\.count \+ 1/);
  assert.match(posts, /firstSeenAt == request\.time/);
  assert.match(posts, /lastSeenAt == request\.time/);
  assert.match(posts, /allow delete: if false/);
  assert.match(opens, /openId == 'current'/);
  assert.match(opens, /keys\(\)\.hasOnly\(\['count', 'firstOpenedAt', 'lastOpenedAt'\]\)/);
  assert.match(opens, /count == resource\.data\.count \+ 1/);
  const portal = readFileSync("kunde/kunde.js", "utf8");
  assert.match(portal, /noteSeenPosts\(seen\)/);
  assert.match(portal, /seenPostIds/);
  assert.match(portal, /increment\(1\)/);
  const app = readFileSync("www/app.js", "utf8");
  assert.match(app, /postViewText\(/);
  assert.match(app, /portalOpenText\(/);
});

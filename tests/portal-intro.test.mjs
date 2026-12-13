import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const INTRO = "Du får bilder og oppdateringer underveis, så du vet hele tiden hvor jobben står. Tillegg og endringer avtales med deg før de gjøres, så sluttregningen ikke kommer som en overraskelse.";

test("velkomsten ligger øverst i prosjektkortet, også for eksempel og forhåndsvisning", () => {
  const portal = readFileSync("kunde/kunde.js", "utf8");
  const render = portal.slice(portal.indexOf("function render()"), portal.indexOf("function demoReviewCard"));
  const card = render.indexOf('el("p", { class: "muted" }, "Ditt prosjekt")');
  const intro = render.indexOf("PORTAL_INTRO");
  const payments = render.indexOf('id: "payment-card"');
  assert.ok(card > 0 && intro > card && payments > intro);
  assert.match(portal, new RegExp(INTRO.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.equal(/bestill|godkjenn/i.test(INTRO), false);
  assert.match(render, /if \(previewMode\)/);
  assert.match(render, /if \(demo\(\)\)/);
});

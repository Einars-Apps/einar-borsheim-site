import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";

const DEMO_URL = "https://einar-borsheim.com/kunde/?p=pDkMoUGKZ7bGa6iTTD3X&amp;t=3bfMxAZ2yBFR";

test("forsiden og kontakt viser eksempelprosjektet uten priser", () => {
  const home = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const kontaktStart = home.indexOf('id="kontakt"');
  const kontakt = home.slice(kontaktStart, home.indexOf("</section>", kontaktStart));
  const forside = home.slice(0, kontaktStart);
  assert.match(forside, /class="portal-demo fade-up"/);
  assert.match(kontakt, /class="portal-demo"/);
  assert.equal((home.match(/Se hvordan du følger jobben din i kundeportalen/g) || []).length, 2);
  assert.equal((home.match(/Som kunde får du din egen side med bilder, dokumentasjon og kostnader underveis\./g) || []).length, 2);
  assert.equal((home.match(/data-demo-kundeportal/g) || []).length, 2);
  assert.equal((home.match(new RegExp(DEMO_URL.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g")) || []).length, 2);
  assert.equal((home.match(/target="_blank" rel="noopener"/g) || []).length, 2);
  assert.equal((home.match(/>Se eksempelprosjekt</g) || []).length, 2);
  assert.equal(/kr\s*\d/.test(home.slice(home.indexOf("portal-demo"), home.lastIndexOf("portal-demo") + 400)), false);
});

test("klikk på eksempelprosjektet er et vanlig GA4-event", () => {
  const script = readFileSync(new URL("../script.js", import.meta.url), "utf8");
  const start = script.indexOf('link.hasAttribute("data-demo-kundeportal")');
  assert.notEqual(start, -1);
  const block = script.slice(start, start + 180);
  assert.match(block, /gtag\("event", "demo_kundeportal_click", \{ link_url: href \}\)/);
  assert.equal(block.includes("adsKonvertering"), false);
  assert.equal(block.includes("conversion"), false);
});

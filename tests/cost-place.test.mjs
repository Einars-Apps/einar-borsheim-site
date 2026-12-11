import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { customerSeesCost } from "../www/js/cost.js";

function sliceFn(source, name, next) {
  const start = source.indexOf(`function ${name}`);
  const end = source.indexOf(`function ${next}`);
  assert.ok(start >= 0 && end > start, name);
  return source.slice(start, end);
}

test("nåværende kostnad ligger i Tilbud og endringer, og prosjektet gjenbruker samme bryter", () => {
  const app = readFileSync("www/app.js", "utf8");
  const offers = sliceFn(app, "mountOffers", "fikenLinkPatch");
  const project = sliceFn(app, "mountProject", "loadDrainagePhotos");
  const visibility = readFileSync("www/js/portal-visibility.js", "utf8");
  assert.match(offers, /renderCostOverview\(/);
  assert.match(offers, /Vis kostnad for kunden i portalen/);
  assert.match(offers, /showCostToCustomer: shareCost\.checked === true/);
  assert.equal(project.includes("renderCostOverview"), false);
  assert.equal(project.includes("showCostToCustomer"), false);
  assert.match(project, /renderCustomerVisibility\(/);
  assert.match(visibility, /if \(id === "kostnad"\) return \{ showCostToCustomer: on \}/);
  assert.equal(customerSeesCost({}), false);
  assert.equal(customerSeesCost({ showCostToCustomer: false }), false);
  assert.equal(customerSeesCost({ showCostToCustomer: true }), true);
});

test("portalen viser kostnaden inne i Tilbud og endringer, og bare når bryteren er på", () => {
  const portal = readFileSync("kunde/kunde.js", "utf8");
  const heading = portal.indexOf('el("h2", {}, "Tilbud og endringer")');
  const slot = portal.indexOf('id: "cost-slot"');
  assert.ok(heading > 0 && slot > heading);
  assert.equal(portal.slice(0, heading).includes('id: "cost-slot"'), false);
  assert.match(portal, /if \(offerPosts\.length \|\| customerSeesCost\(project\)\)/);
  assert.match(portal, /if \(customerSeesCost\(project\)\) box\.append\(el\("div", \{ id: "cost-slot" \}\)\)/);
  const payments = portal.indexOf('id: "payment-card"');
  const summary = portal.indexOf('id: "seksjon-prisoppsummering"');
  const docs = portal.indexOf('id: "seksjon-dokumentasjon"');
  assert.ok(payments > 0 && summary > payments && docs > summary);
  assert.match(portal, /Prisoppsummering/);
  assert.match(portal, /Kort oversikt over hva som er gjort, hva som gjenstår og totalprisen\./);
  const jumps = readFileSync("www/js/portal-visibility.js", "utf8");
  const payJump = jumps.indexOf('id: "seksjon-betalinger"');
  const sumJump = jumps.indexOf('id: "seksjon-prisoppsummering"');
  const docJump = jumps.indexOf('id: "seksjon-dokumentasjon"');
  assert.ok(payJump > 0 && sumJump > payJump && docJump > sumJump);
  const costView = readFileSync("www/js/cost-view.js", "utf8");
  const kundeBranch = costView.slice(costView.indexOf('if (audience === "kunde")'), costView.indexOf("return el(\"section\", { class: \"card continue cost-box\" }", costView.indexOf('if (audience === "kunde")') + 10));
  assert.equal(kundeBranch.includes("Påløpt hittil"), false);
  assert.match(costView, /export function renderCustomerPriceSummary/);
  assert.match(costView.slice(costView.indexOf("export function renderCustomerPriceSummary"), costView.indexOf("function moneyLine")), /Påløpt hittil/);
});

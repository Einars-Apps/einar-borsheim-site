import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CUSTOMER_SHARE_SENDS_MAIL,
  customerShareMail,
  customerSharePlan,
  portalUrl,
  projectShareSubject,
  projectShareText,
} from "../www/js/logic.js";
import { shareTargets } from "../www/js/offers.js";

const project = {
  name: "Hagen",
  customerName: "Kari",
  customerEmail: "kari@example.com",
  customerPhone: "900 00 000",
};
const url = portalUrl("p1", "tok");

test("delingsmailen nevner kostnad, bilder og kundelenken", () => {
  assert.equal(projectShareSubject(project), "Følg prosjektet «Hagen»");
  const text = projectShareText(project, url);
  assert.match(text, /^Hei Kari!/);
  assert.match(text, /følge prosjektet «Hagen»/);
  assert.match(text, /kostnad og bilder/);
  assert.equal(text.split(url).length - 1, 1);
  assert.match(text, /Vennlig hilsen\nEinar A Børsheim\nEriksvei 13\n1386 Asker\npost@einar-borsheim\.com$/);
  assert.equal(projectShareText({ name: "" }, url).startsWith("Hei!"), true);
  assert.match(projectShareText({ name: "" }, url), /«prosjektet»/);
});

test("kunden med e-post får mailto, ikke kø, og lenken står bare én gang", () => {
  assert.equal(CUSTOMER_SHARE_SENDS_MAIL, false);
  assert.equal(customerSharePlan({ email: project.customerEmail }), "mailto");
  assert.equal(customerSharePlan({ email: "  " }), "share");
  assert.equal(customerSharePlan({ email: project.customerEmail, sendsMail: true }), "queue");
  const mail = customerShareMail(project, url);
  assert.deepEqual(Object.keys(mail).sort(), ["message", "to"]);
  assert.equal(mail.to, "kari@example.com");
  assert.equal(mail.message.subject, "Følg prosjektet «Hagen»");
  assert.match(mail.message.text, /kostnad og bilder/);
  const [email] = shareTargets({
    email: project.customerEmail,
    text: mail.message.text,
    url,
    subject: mail.message.subject,
  });
  assert.equal(email.id, "email");
  assert.match(email.href, /^mailto:kari@example.com\?/);
  const params = new URLSearchParams(email.href.slice(email.href.indexOf("?") + 1));
  assert.equal(params.get("subject"), "Følg prosjektet «Hagen»");
  assert.equal(params.get("body").split(url).length - 1, 1);
});

test("Del med kunde bruker planen og beholder deling og kopiering", () => {
  const app = readFileSync("www/app.js", "utf8");
  const share = app.slice(app.indexOf("async function shareProject"), app.indexOf("function chooseFiles"));
  assert.match(share, /customerSharePlan\(\{ email: project\.customerEmail \}\)/);
  assert.match(share, /openShareSheet\(/);
  assert.match(share, /projectShareSubject\(project\)/);
  assert.match(share, /shareText\("Del med kunde"/);
  assert.match(share, /copyLink\(url\)/);
  assert.match(share, /plan === "queue"/);
  const sheet = app.slice(app.indexOf("function openShareSheet"), app.indexOf("const tokenJobs"));
  assert.match(sheet, /Del på annen måte/);
  assert.match(sheet, /Kopier lenke/);
  assert.match(sheet, /post@einar-borsheim\.com/);
});

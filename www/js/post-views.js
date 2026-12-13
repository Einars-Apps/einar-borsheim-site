import { toDate } from "./logic.js";

export const DEMO_PORTAL_ID = "pDkMoUGKZ7bGa6iTTD3X";
export const ADMIN_VIEW_EMAIL = "e.bors@hotmail.com";

export function isDemoPortal({ isDemo = false, projectId = "" } = {}) {
  return isDemo === true || String(projectId || "") === DEMO_PORTAL_ID;
}

export function shouldCountPortalViews({ preview = false, email = "" } = {}) {
  if (preview) return false;
  if (String(email || "").trim().toLowerCase() === ADMIN_VIEW_EMAIL) return false;
  return true;
}

export function referrerCategory(referrer) {
  const raw = String(referrer || "").trim();
  if (!raw) return "annet";
  let host = "";
  try {
    host = new URL(raw).hostname.toLowerCase().replace(/\.$/, "").replace(/^www\./, "");
  } catch {
    return "annet";
  }
  if (host === "einar-borsheim.com" || host.endsWith(".einar-borsheim.com")) return "nettsted";
  return "annet";
}

export function viewClock(value) {
  const date = toDate(value);
  if (!date) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Oslo",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const part = (type) => parts.find((entry) => entry.type === type)?.value || "";
  const day = part("day");
  const month = part("month");
  const hour = part("hour");
  const minute = part("minute");
  if (!day || !month || !hour || !minute) return "";
  return `${day}.${month}. kl. ${hour}:${minute}`;
}

export function postViewText(view) {
  const count = Number(view?.count) || 0;
  if (count < 1) return "Ikke sett av kunden ennå";
  const times = count === 1 ? "1 gang" : `${count} ganger`;
  const when = viewClock(view.lastSeenAt);
  return when ? `Sett av kunden ${times} · sist ${when}` : `Sett av kunden ${times}`;
}

export function portalOpenText(view) {
  const count = Number(view?.count) || 0;
  if (count < 1) return "Portalen er ikke åpnet av kunden ennå";
  const times = count === 1 ? "1 gang" : `${count} ganger`;
  const when = viewClock(view.lastOpenedAt);
  return when ? `Portalen er åpnet ${times}, sist ${when}` : `Portalen er åpnet ${times}`;
}

function referrerBit(count, label) {
  const total = Number(count) || 0;
  if (total < 1) return "";
  const times = total === 1 ? "1 gang" : `${total} ganger`;
  return `${label} ${times}`;
}

export function referrerBreakdownText(opens) {
  return [
    referrerBit(opens?.nettsted?.count, "Fra nettsiden"),
    referrerBit(opens?.annet?.count, "Direkte eller annet"),
  ].filter(Boolean).join(" · ");
}

export function fdvDownloadKey(pathOrName) {
  const name = String(pathOrName || "").replace(/\\/g, "/").split("/").pop().trim().toLowerCase();
  if (!name.endsWith(".pdf")) return "";
  const stem = name.slice(0, -4)
    .replace(/[^a-z0-9_.-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 80);
  if (!/^[a-z0-9]/.test(stem)) return "";
  return `fdv-${stem}.pdf`;
}

export function hmsDownloadKey(docId) {
  const id = String(docId || "").trim();
  if (!/^[A-Za-z0-9]{1,128}$/.test(id)) return "";
  return id;
}

export function downloadViewText(view, label) {
  const name = label === "HMS" ? "HMS" : "FDV";
  const count = Number(view?.count) || 0;
  if (count < 1) return `${name} ikke lastet ned ennå`;
  const times = count === 1 ? "1 gang" : `${count} ganger`;
  const when = viewClock(view?.lastAt);
  const lead = `${name} lastet ned ${times}`;
  return when ? `${lead} · sist ${when}` : lead;
}

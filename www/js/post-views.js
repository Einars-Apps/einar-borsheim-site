import { toDate } from "./logic.js";

export const DEMO_PORTAL_ID = "pDkMoUGKZ7bGa6iTTD3X";
export const ADMIN_VIEW_EMAIL = "e.bors@hotmail.com";

export function shouldCountPortalViews({ preview = false, isDemo = false, projectId = "", email = "" } = {}) {
  if (preview) return false;
  if (isDemo === true) return false;
  if (String(projectId || "") === DEMO_PORTAL_ID) return false;
  if (String(email || "").trim().toLowerCase() === ADMIN_VIEW_EMAIL) return false;
  return true;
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

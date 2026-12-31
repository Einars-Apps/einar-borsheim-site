import { firebaseConfig } from "./firebase-config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-app.js";
import { getAuth, signInAnonymously } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  collection,
  addDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  serverTimestamp,
  getDocs,
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";
import {
  getStorage,
  ref,
  uploadBytes,
  getBlob,
  getDownloadURL,
  getMetadata,
  listAll,
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-storage.js";
import {
  PORTAL_PREVIEW_APP,
  PORTAL_PREVIEW_BANNER,
  PORTAL_PREVIEW_NOTE,
  applyPortalPreviewLock,
  approvalLine,
  customerOwnPending,
  customerVisibleContent,
  customerVisibleDocument,
  formatDay,
  formatWhen,
  isCompleted,
  isPortalPreview,
  normalizedCustomerName,
  portalAccessStep,
  projectIdentityText,
} from "../www/js/logic.js";
import {
  alternativeHeading,
  alternativePriceText,
  chosenAlternative,
  customerOfferStatusLabel,
  isOfferItem,
  offerStatus,
  offerTypeLabel,
} from "../www/js/offers.js";
import { changeText, customerSeesCost, liveCost } from "../www/js/cost.js";
import { renderCostOverview, renderCustomerPriceSummary, renderPaymentSummary } from "../www/js/cost-view.js";
import { householdAllocation, normalizeHouseholds } from "../www/js/households.js";
import { renderHouseholdAllocation } from "../www/js/household-view.js";
import {
  DEMO_BANNER,
  DEMO_FDV_NOTE,
  DEMO_GUIDE,
  DEMO_GUIDE_TITLE,
  DEMO_SECTION_NOTES,
  portalReportText,
  reviewByline,
} from "../www/js/demo.js";
import { FDV_FETCH_ERROR, fdvDownloadOpen } from "../www/js/fdv.js";
import { formatFileSize, portalReportSources, reportDisplayName } from "../www/js/report-files.js";
import { renderFdvWait } from "../www/js/fdv-view.js";
import { portalSectionVisible } from "../www/js/portal-visibility.js";
import { fillPortalNav, renderPortalNav } from "../www/js/portal-visibility-view.js";
import { renderCustomerRequests } from "../www/js/requests-view.js";
import { canSpeak, dictate } from "../www/js/speech.js";
import {
  collectSharedPhotos,
  galleryPage,
  galleryPageLabels,
  galleryPageSize,
  galleryShowsPager,
  isTrashedPhoto,
  fdvPhotosForReport,
  photoKey,
  photoTag,
  redundantPhotoItem,
  sortPhotos,
} from "../www/js/photos.js";
import { gpsLabel, photoWhen, showGpsInReport } from "../www/js/place.js";
import { mapAnchor, openPhotoViewer } from "../www/js/photo-view.js";
import { renderCustomerHms } from "../www/js/hms-view.js";
import { generateWorkReportPdf } from "../www/js/pdf.js";
import { FDV_PROBLEM_TEXT, buildPhotoZip, buildWorkReportPhotos, fdvMaintenanceText, fdvScopeLine, orderedWorkPhotos, previewWatermarkText, reportDetailSections, workDateRange } from "../www/js/work-report.js";

const params = new URLSearchParams(window.location.search);
const projectId = params.get("p");
const token = params.get("t");
const previewMode = isPortalPreview(params);
const demo = () => project?.isDemo === true;
const PORTAL_INTRO = "Du får bilder og oppdateringer underveis, så du vet hele tiden hvor jobben står. Tillegg og endringer avtales med deg før de gjøres, så sluttregningen ikke kommer som en overraskelse.";
const app = previewMode ? initializeApp(firebaseConfig, PORTAL_PREVIEW_APP) : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);

const viewLoading = document.getElementById("view-loading");
const viewError = document.getElementById("view-error");
const viewProject = document.getElementById("view-project");

let uid = "";
let project = null;
let approvedItems = [];
let ownItems = [];
let legacyPhotos = [];
let approvedDocs = [];
let ownDocs = [];
let hmsDocs = [];
let thread = [];
let costState = null;
let costHistory = [];
let payments = [];
let requests = [];
let stopCost = null;
let stopCostLog = null;
let stopPayments = null;

function watchPayments() {
  if (stopPayments) return;
  stopPayments = onSnapshot(collection(db, "projects", projectId, "payments"), (snap) => {
    payments = snap.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
    if (document.getElementById("payment-slot")) paintPayments();
    if (document.getElementById("cost-slot")) paintCost();
    paintFdv();
    paintAllocation();
    if (document.getElementById("seksjon-dokumentasjon")) render();
  }, (error) => console.error(error));
}

function watchCost() {
  if (!customerSeesCost(project)) {
    if (stopCost) stopCost();
    if (stopCostLog) stopCostLog();
    stopCost = null;
    stopCostLog = null;
    costState = null;
    costHistory = [];
    return;
  }
  if (!stopCost) {
    stopCost = onSnapshot(doc(db, "projects", projectId, "quantities", "live"), (snap) => {
      costState = snap.exists() ? snap.data() : null;
      if (document.getElementById("cost-slot")) paintCost();
      if (document.getElementById("payment-slot")) paintPayments();
      paintAllocation();
    }, (error) => console.error(error));
  }
  if (!stopCostLog) {
    stopCostLog = onSnapshot(query(collection(db, "projects", projectId, "costLog"), orderBy("at", "desc")), (snap) => {
      costHistory = snap.docs.map((docSnap) => docSnap.data());
      if (document.getElementById("cost-slot")) paintCost();
      if (document.getElementById("payment-slot")) paintPayments();
      paintAllocation();
    }, (error) => console.error(error));
  }
}
function show(view) {
  for (const node of [viewLoading, viewError, viewProject]) node.classList.add("hidden");
  view.classList.remove("hidden");
}

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key === "class") node.className = value;
    else if (key === "value") node.value = value;
    else if (key.startsWith("on") && typeof value === "function") node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (value === true) node.setAttribute(key, "");
    else node.setAttribute(key, String(value));
  }
  for (const child of [].concat(children)) {
    if (child == null || child === false) continue;
    node.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return node;
}

function field(label, input) {
  return el("label", { class: "field" }, [label, input]);
}

async function compressImage(file, maxDimension = 1600, quality = 0.75) {
  const bitmap = await createImageBitmap(file);
  try {
    let { width, height } = bitmap;
    if (width > height && width > maxDimension) {
      height = Math.round((height * maxDimension) / width);
      width = maxDimension;
    } else if (height > maxDimension) {
      width = Math.round((width * maxDimension) / height);
      height = maxDimension;
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, width);
    canvas.height = Math.max(1, height);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (!blob) throw new Error("tomt bilde");
    return blob;
  } finally {
    bitmap.close?.();
  }
}

function displayUrl(value) {
  const url = String(value || "");
  if (!url || url.length > 2000) return "";
  if (url.startsWith("https://")) return url;
  if (url.startsWith("http://127.0.0.1:9199/") || url.startsWith("http://localhost:9199/")) return url;
  return "";
}

function mergedItems() {
  const map = new Map();
  for (const item of approvedItems) map.set(item.id, item);
  for (const item of ownItems) map.set(item.id, item);
  return [...map.values()]
    .filter((item) => customerVisibleContent(item, uid))
    .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
}

let renderAfterBlur = false;
let portalGeneration = 0;
const portalPhotos = new Map();
let gpsById = new Map();
let stopGps = null;

function annotatePortalPhoto(photo, item) {
  return {
    ...photo,
    itemId: item?.id || photo.itemId || "",
    step: photo.step || item?.step || "",
    comment: photo.caption || item?.text || "",
    itemText: item?.text || "",
    itemTitle: item?.title || "",
  };
}

function legacyAnnotated() {
  return legacyPhotos
    .filter((photo) => !isTrashedPhoto(photo))
    .map((photo) => annotatePortalPhoto(photo, { id: `legacy-${photo.id}`, text: photo.caption || "", step: "" }));
}

function portalFlat() {
  return [...portalPhotos.values()].flat().concat(legacyAnnotated());
}
let notice = "";

function paintCost() {
  const slot = document.getElementById("cost-slot");
  if (!slot) return;
  const items = mergedItems();
  const summary = liveCost({
    cost: costState,
    prices: {},
    items,
    requests,
  });
  slot.replaceChildren(renderCostOverview({
    summary,
    history: costHistory.map((entry) => ({
      at: entry.at,
      when: formatWhen(entry.at),
      byName: entry.byName || "Einar",
      text: entry.text || changeText(entry),
      field: entry.field,
      from: entry.from,
      to: entry.to,
      unit: entry.unit || "",
      label: entry.label || "",
      lineId: entry.lineId || "",
    })),
    items,
    audience: "kunde",
    editable: false,
    showPreview: false,
    showPayments: false,
    payments,
  }));
  paintPriceSummary();
  if (!demo()) return;
  slot.prepend(el("p", { class: "muted demo-note" }, DEMO_SECTION_NOTES.kostnad));
  const tillegg = [...slot.querySelectorAll("h3")].find((node) => node.textContent === "Andre tillegg");
  const note = el("p", { class: "muted demo-note" }, DEMO_SECTION_NOTES.tillegg);
  if (tillegg) tillegg.after(note);
  else slot.append(note);
}

function paintPriceSummary() {
  const slot = document.getElementById("price-summary-slot");
  if (!slot) return;
  const summary = liveCost({
    cost: costState,
    prices: {},
    items: mergedItems(),
    requests,
  });
  slot.replaceChildren(renderCustomerPriceSummary(summary));
}

function paintPayments() {
  const slot = document.getElementById("payment-slot");
  if (!slot) return;
  const summary = customerSeesCost(project)
    ? liveCost({ cost: costState, prices: {}, items: mergedItems(), requests })
    : null;
  const summaryNode = renderPaymentSummary({
    id: "seksjon-betalinger",
    payments,
    summary,
    showBalance: summary != null,
    prominent: true,
    editable: false,
    households: normalizeHouseholds(project?.households),
  });
  slot.replaceChildren(...(demo() ? [el("p", { class: "muted demo-note" }, DEMO_SECTION_NOTES.betalinger), summaryNode] : [summaryNode]));
}

function reportLink(href, name) {
  return el("div", { class: "k-stack" }, [
    el("p", {}, reportDisplayName(name)),
    el("a", {
      class: "pdf-link",
      href,
      target: "_blank",
      rel: "noopener",
    }, "Åpne"),
    el("a", {
      class: "pdf-link",
      href,
      download: name || "rapport.pdf",
      target: "_blank",
      rel: "noopener",
    }, "Last ned"),
  ]);
}

function demoFdvLead() {
  if (!demo() || !fdvDownloadOpen({ project, payments })) return null;
  return el("p", { class: "muted demo-note" }, DEMO_FDV_NOTE);
}

function showFdvFiles(slot, files) {
  const lead = demoFdvLead();
  if (!files?.length) {
    slot.replaceChildren(...[lead, el("p", { class: "muted" }, "Sluttrapporten legges her når den er klar.")].filter(Boolean));
    return;
  }
  const stack = el("div", { class: "k-stack" });
  if (lead) stack.append(lead);
  for (const file of files) {
    const meta = [formatWhen(file.updated), file.size ? formatFileSize(file.size) : ""].filter(Boolean).join(" · ");
    const block = reportLink(file.url, file.name);
    if (meta) block.insertBefore(el("p", { class: "muted" }, meta), block.children[1] || null);
    stack.append(block);
  }
  slot.replaceChildren(stack);
}

function paintFdv() {
  const slot = document.getElementById("fdv-slot");
  if (!slot || !project) return;
  if (!fdvDownloadOpen({ project, payments })) {
    slot.replaceChildren(renderFdvWait());
    return;
  }
  const sources = portalReportSources(project, projectId);
  const indexed = Array.isArray(project.reportFiles) || sources.length > 0;
  slot.replaceChildren(el("p", { class: "muted" }, "Henter FDV-dokumentasjonen…"));
  const stillOpen = () => slot.isConnected && fdvDownloadOpen({ project, payments });
  const showError = () => {
    if (!stillOpen()) return;
    const lead = demoFdvLead();
    slot.replaceChildren(...[lead, el("p", { class: "muted" }, FDV_FETCH_ERROR)].filter(Boolean));
  };
  const loadKnown = async (items) => {
    const files = [];
    let failed = false;
    for (const item of items) {
      try {
        const url = displayUrl(await getDownloadURL(ref(storage, item.path)));
        if (url) files.push({ name: item.name, url, size: 0, updated: item.uploadedAt || "", path: item.path });
        else failed = true;
      } catch (error) {
        console.error(error);
        failed = true;
      }
    }
    return { files, failed };
  };
  const finish = ({ files, failed }) => {
    if (!stillOpen()) return;
    if (files.length) showFdvFiles(slot, files);
    else if (failed) showError();
    else showFdvFiles(slot, []);
  };
  if (indexed) {
    loadKnown(sources).then(finish).catch(showError);
    return;
  }
  listAll(ref(storage, `projects/${projectId}/rapport`)).then(async (listed) => {
    const files = [];
    for (const item of listed.items || []) {
      if (!String(item.name || "").toLowerCase().endsWith(".pdf")) continue;
      const url = displayUrl(await getDownloadURL(item));
      if (!url) continue;
      let size = 0;
      let updated = "";
      try {
        const meta = await getMetadata(item);
        size = Number(meta.size) || 0;
        updated = meta.updated || meta.timeCreated || "";
      } catch {
        /* størrelse er valgfri */
      }
      files.push({ name: item.name, url, size, updated, path: item.fullPath });
    }
    return { files, failed: false };
  }).then(finish).catch((error) => {
    console.error(error);
    showError();
  });
}

function paintAllocation() {
  const slot = document.getElementById("allocation-slot");
  if (!slot || !project) return;
  const showTotal = portalSectionVisible(project, "kostnad");
  const showPayments = portalSectionVisible(project, "betalinger");
  const summary = showTotal
    ? liveCost({ cost: costState, prices: {}, items: mergedItems(), requests })
    : null;
  const allocation = householdAllocation({
    households: project.households,
    totalEx: summary?.estimated?.exVat || 0,
    totalInc: summary?.estimated?.incVat || 0,
    payments: showPayments ? payments : [],
  });
  const node = renderHouseholdAllocation({
    allocation,
    showTotal: Boolean(showTotal && summary),
    showPayments,
  });
  const lead = demo() ? el("p", { class: "muted demo-note" }, DEMO_SECTION_NOTES.fordeling) : null;
  slot.replaceChildren(...[lead, node || (lead ? null : el("p", { class: "muted" }, ""))].filter(Boolean));
}

function paintRequests() {
  const slot = document.getElementById("request-slot");
  if (!slot) return;
  const node = renderCustomerRequests({ requests });
  node.id = "seksjon-foresporsler";
  slot.replaceChildren(node);
  if (previewMode || demo()) applyPortalPreviewLock(slot);
  if (demo()) {
    const title = node.querySelector("h2");
    title?.after(el("p", { class: "muted demo-note" }, DEMO_SECTION_NOTES.foresporsler));
  }
}

function render() {
  if (!project) return;
  const active = document.activeElement;
  const typing = active && viewProject.contains(active) && (active.tagName === "INPUT" || active.tagName === "TEXTAREA");
  if (typing) {
    paintCost();
    paintPayments();
    paintFdv();
    paintAllocation();
    paintRequests();
    if (!renderAfterBlur) {
      renderAfterBlur = true;
      active.addEventListener("blur", () => {
        renderAfterBlur = false;
        render();
      }, { once: true });
    }
    return;
  }
  portalGeneration += 1;
  portalPhotos.clear();
  const items = mergedItems();
  const finished = isCompleted(project);
  const docsOn = portalSectionVisible(project, "dokumentasjon");
  const showPay = portalSectionVisible(project, "betalinger");
  const showCost = portalSectionVisible(project, "kostnad");
  const hasHouseholds = normalizeHouseholds(project.households).length > 0;
  viewProject.replaceChildren();
  if (previewMode) {
    viewProject.append(el("p", { class: "preview-banner", role: "status" }, PORTAL_PREVIEW_BANNER));
    viewProject.append(el("p", { class: "preview-note", role: "note" }, PORTAL_PREVIEW_NOTE));
  }
  if (demo()) {
    viewProject.append(el("p", { class: "preview-banner", role: "status" }, DEMO_BANNER));
    viewProject.append(el("section", { class: "k-card k-stack" }, [
      el("h2", {}, DEMO_GUIDE_TITLE),
      el("p", {}, DEMO_GUIDE),
    ]));
  }
  const nav = renderPortalNav();
  viewProject.append(nav);
  const customerName = normalizedCustomerName(project.customerName);
  viewProject.append(el("section", { class: "k-card k-stack" }, [
    el("p", { class: "muted" }, "Ditt prosjekt"),
    el("h1", {}, project.name || "Prosjekt"),
    el("p", { class: "portal-intro" }, PORTAL_INTRO),
    demo() ? el("p", { class: "muted demo-note" }, DEMO_SECTION_NOTES.prosjekt) : null,
    customerName ? el("p", { class: "customer-name" }, customerName) : null,
    project.description ? el("p", { class: "pre" }, project.description) : null,
    project.address ? el("p", { class: "muted" }, project.address) : null,
    finished ? el("p", { class: "muted" }, `Ferdig ${formatDay(project.completedAt) || ""}`.trim()) : null,
  ]));

  if (showPay) {
    viewProject.append(el("section", { class: "k-card k-stack", id: "payment-card" }, [
      el("div", { id: "payment-slot" }),
    ]));
  }
  if (showCost) {
    viewProject.append(el("section", { class: "k-card k-stack", id: "seksjon-prisoppsummering" }, [
      el("h2", {}, "Prisoppsummering"),
      el("p", { class: "muted" }, "Kort oversikt over hva som er gjort, hva som gjenstår og totalprisen."),
      demo() ? el("p", { class: "muted demo-note" }, DEMO_SECTION_NOTES.prisoppsummering) : null,
      el("div", { id: "price-summary-slot" }),
    ]));
  }
  if (hasHouseholds && (showPay || showCost)) {
    viewProject.append(el("section", { class: "k-card k-stack", id: "seksjon-fordeling" }, [
      el("div", { id: "allocation-slot" }),
    ]));
  }

  const reportCopy = docsOn ? portalReportText(project).trim() : "";
  if (docsOn) {
    const workReport = el("section", { class: "k-doc-part k-doc-work k-stack" }, [
      el("p", { class: "k-doc-badge" }, "1 · Arbeidsrapport"),
      el("h3", {}, "Arbeidsrapport"),
      el("p", { class: "muted" }, "Hva som ble gjort: løsningen, produktene som ble brukt og bilder fra hele jobben."),
      demo() ? el("p", { class: "muted demo-note" }, "Her kan du laste ned arbeidsrapporten og bildene. Det er de samme bildene som vises i galleriet.") : null,
      workReportOpen() ? null : el("p", { class: "muted" }, "Den ferdige arbeidsrapporten med alle bilder kan lastes ned når jobben er avsluttet."),
      el("div", { class: "k-download k-stack" }, [
        el("button", {
          type: "button",
          class: "btn btn-primary k-download",
          disabled: workReportOpen() ? null : true,
          onClick: () => downloadWorkReport("pdf"),
        }, "Last ned arbeidsrapport (PDF)"),
        el("button", {
          type: "button",
          class: "btn btn-ghost k-download",
          disabled: workReportOpen() ? null : true,
          onClick: () => downloadWorkReport("zip"),
        }, "Last ned alle bilder (zip)"),
        el("p", { class: "muted", id: "work-report-status" }, ""),
      ]),
      workReportOpen() ? null : el("div", { id: "work-report-preview", class: "work-preview" }),
    ]);
    if (workReportOpen()) {
      for (const section of reportDetailSections({ ...project, reportText: portalReportText(project) })) {
        if (section.title === "Arbeid utført" && !reportCopy) continue;
        workReport.append(
          el("h4", {}, section.title),
          section.title === "Arbeid utført" && demo() ? el("p", { class: "muted demo-note" }, DEMO_SECTION_NOTES.arbeid) : null,
          el("p", { class: "pre" }, section.text),
        );
      }
      workReport.append(el("p", {}, "Arbeidet ble utført i henhold til tilbud/avtale."));
    }
    const fdvReport = el("section", { class: "k-doc-part k-doc-fdv k-stack" }, [
      el("p", { class: "k-doc-badge" }, "2 · FDV"),
      el("h3", {}, "FDV – forvaltning, drift og vedlikehold"),
      el("p", { class: "muted" }, "Hvordan anlegget bør følges opp fremover: hva du bør sjekke, og hvor ofte."),
      el("p", {}, fdvScopeLine(project)),
      el("div", { id: "fdv-slot" }),
      fdvMaintenanceText(project) ? el("h4", {}, "Anbefalt vedlikehold") : null,
      fdvMaintenanceText(project) ? el("p", { class: "pre" }, fdvMaintenanceText(project)) : null,
      el("h4", {}, "Ved tegn på problemer"),
      el("p", {}, FDV_PROBLEM_TEXT),
      el("h4", {}, "FDV-bilder"),
      el("div", { id: "fdv-photos" }),
    ]);
    const documentation = el("section", { class: "k-card k-stack", id: "seksjon-dokumentasjon" }, [
      el("h2", {}, "Dokumentasjon"),
      el("p", { class: "muted" }, DEMO_SECTION_NOTES.dokumentasjon),
      workReport,
      fdvReport,
    ]);
    viewProject.append(documentation);
  }
  if (portalSectionVisible(project, "bilder")) {
    viewProject.append(el("section", { id: "seksjon-bilder", class: "k-card k-stack", hidden: true }, [
      el("h2", {}, "Bilder"),
    ]));
  }

  const offerPosts = (portalSectionVisible(project, "tilbudEndringer") ? items : []).filter((item) => isOfferItem(item) && item.fikenBase !== true && item.approved === true && item.approvalRequested === true);
  if (offerPosts.length || customerSeesCost(project)) {
    const box = el("section", {
      class: "k-card k-stack",
      id: offerPosts.length ? "seksjon-tilbud-endringer" : null,
    }, [
      offerPosts.length ? el("h2", {}, "Tilbud og endringer") : null,
    ]);
    if (offerPosts.length) {
      if (demo()) box.append(el("p", { class: "muted demo-note" }, DEMO_SECTION_NOTES.tilbud));
      box.append(el("p", { class: "muted" }, "Her kan du lese tilbud og endringer. De er til informasjon, og du trenger ikke velge eller godkjenne noe. Pris kr 0,00 er inkludert."));
      for (const item of offerPosts) box.append(offerCard(item));
    }
    if (customerSeesCost(project)) box.append(el("div", { id: "cost-slot" }));
    viewProject.append(box);
  }

  if (portalSectionVisible(project, "foresporsler")) {
    const requestSlot = el("div", { id: "request-slot" });
    viewProject.append(requestSlot);
    paintRequests();
  }

  const groups = [
    ["tilbud", "Tilbud", "seksjon-tilbud", "tilbud"],
    ["endring", "Endringer", "seksjon-endringer", "endringer"],
    ["avvik", "Avvik", "seksjon-avvik", "endringer"],
  ];
  for (const [kind, title, sectionId, flag] of groups) {
    if (!portalSectionVisible(project, flag)) continue;
    const rows = items.filter((item) => item.kind === kind && item.approved === true && !isOfferItem(item));
    if (!rows.length) continue;
    const sectionNotes = {
      tilbud: DEMO_SECTION_NOTES.tilbudNotat,
      endring: DEMO_SECTION_NOTES.endringer,
      avvik: DEMO_SECTION_NOTES.avvik,
    };
    const section = el("section", { class: "k-card k-stack", id: sectionId }, [
      el("h2", {}, title),
      demo() ? el("p", { class: "muted demo-note" }, sectionNotes[kind]) : null,
    ]);
    for (const item of rows) section.append(itemCard(item));
    viewProject.append(section);
  }

  if (portalSectionVisible(project, "grunnlag")) {
    const mine = items.filter((item) => item.kind === "kunde" && item.createdBy === uid);
    const inbox = el("section", { class: "k-card k-stack", id: "seksjon-grunnlag" }, [
      el("h2", {}, "Grunnlag fra deg"),
      demo() ? el("p", { class: "muted demo-note" }, DEMO_SECTION_NOTES.grunnlag) : null,
      el("p", { class: "muted" }, "Har du bilder eller informasjon vi ikke har? Last opp f.eks. eldre bilder av tomten, fuktige steder, rør eller tegninger. Einar ser gjennom alt og legger det som er nyttig inn i dokumentasjonen."),
      notice ? el("p", { class: "notice" }, notice) : null,
      submissionForm(),
      ...mine.map((item) => itemCard(item, true)),
    ]);
    viewProject.append(inbox);
  }
  if (portalSectionVisible(project, "meldinger")) {
    const messages = messageSection();
    messages.id = "seksjon-meldinger";
    viewProject.append(messages);
  }
  if (docsOn) {
    viewProject.append(documentSection());
  }
  if (portalSectionVisible(project, "hms")) {
    const hms = renderCustomerHms(hmsDocs);
    if (hms) {
      if (demo()) {
        const title = hms.querySelector("h2");
        title?.after(el("p", { class: "muted demo-note" }, DEMO_SECTION_NOTES.hms));
      }
      viewProject.append(hms);
    } else if (demo()) {
      viewProject.append(el("section", { class: "k-card k-stack", id: "hms" }, [
        el("h2", {}, "HMS"),
        el("p", { class: "muted demo-note" }, DEMO_SECTION_NOTES.hms),
      ]));
    }
  }

  if (demo() || portalSectionVisible(project, "vurdering")) {
    const rate = el("section", { class: "k-card k-stack", id: "seksjon-vurdering" }, [el("h2", {}, "Vurdering")]);
    if (demo()) {
      rate.append(el("p", { class: "muted demo-note" }, DEMO_SECTION_NOTES.vurdering));
      const samples = items.filter((item) => item.kind === "vurdering" && item.reviewer);
      if (samples.length) {
        rate.append(el("h3", {}, "Slik kan en vurdering se ut"));
        for (const item of samples) rate.append(demoReviewCard(item));
      }
    }
    const ratings = items.filter((item) => item.kind === "vurdering" && item.createdBy === uid);
    if (!finished && !demo()) {
      rate.append(el("p", { class: "muted" }, "Du kan legge igjen stjerner og en kommentar når oppdraget er markert ferdig."));
    } else {
      for (const item of ratings) rate.append(itemCard(item, true));
      rate.append(ratingForm());
    }
    viewProject.append(rate);
  }
  paintCost();
  paintPayments();
  paintFdv();
  paintWorkPreview();
  paintAllocation();

  paintPortalPhotos();
  fillPortalNav(nav);
  for (const item of items) hydrate(item);
  applyPortalPreviewLock((previewMode || demo()) ? viewProject : null);
}

function demoReviewCard(item) {
  const byline = reviewByline(item);
  return el("article", { class: "k-card" }, [
    el("p", {}, `${item.stars || "–"} av 5`),
    item.text ? el("p", { class: "pre" }, item.text) : null,
    byline ? el("p", { class: "muted" }, byline) : null,
  ]);
}

function itemCard(item, showStatus = false) {
  const card = el("article", { class: "k-card", id: `item-${item.id}` }, [
    el("h3", {}, item.title || (item.kind === "vurdering" ? `${item.stars || "–"} av 5` : "Notat")),
    showStatus ? el("p", {}, item.approved ? el("span", { class: "pill pill-ok" }, "Lagt inn") : el("span", { class: "pill" }, "Einar ser på det")) : null,
    item.kind === "vurdering" && item.title ? el("p", {}, `${item.stars || "–"} av 5`) : null,
    item.text ? el("p", { class: "pre" }, item.text) : null,
    el("p", { class: "muted" }, formatWhen(item.createdAt)),
    approvalNote(item),
    el("div", { class: "k-stack", id: `media-${item.id}` }),
    el("div", { id: `comments-${item.id}` }),
    commentForm(item.id),
  ]);
  return card;
}

function commentForm(itemId) {
  const input = el("textarea", { rows: "2", maxlength: "2000", placeholder: "Legg til en kommentar" });
  const form = el("form", { class: "k-stack" }, [
    demo() ? el("p", { class: "muted demo-note" }, DEMO_SECTION_NOTES.kommentar) : null,
    input,
    mic(input),
    el("button", { type: "submit", class: "btn btn-ghost" }, "Send kommentar"),
  ]);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (previewMode || demo()) return;
    const text = input.value.trim();
    if (!text) return;
    form.querySelector("button").disabled = true;
    try {
      await addDoc(collection(db, "projects", projectId, "items", itemId, "comments"), {
        text,
        source: "kunde",
        authorName: "Kunde",
        approved: false,
        createdBy: uid,
        createdAt: serverTimestamp(),
      });
      input.value = "";
    } catch (error) {
      console.error(error);
      alert("Kommentaren ble ikke sendt. Prøv igjen.");
    } finally {
      form.querySelector("button").disabled = false;
    }
  });
  return form;
}

function withPortalPlace(photo) {
  if (!showGpsInReport(project)) return photo;
  const place = gpsById.get(photo.id);
  return place ? { ...photo, ...place } : photo;
}

function workReportOpen() {
  return fdvDownloadOpen({ project, payments });
}

function presentPhoto(photo) {
  const thumb = displayUrl(photo.thumbUrl);
  if (!workReportOpen()) {
    return withPortalPlace({ ...photo, url: thumb, thumbUrl: thumb });
  }
  const full = displayUrl(photo.url || photo.thumbUrl);
  return withPortalPlace({ ...photo, url: full, thumbUrl: thumb || full });
}

function portalFigures(photos, all) {
  const usable = photos.map(presentPhoto).filter((photo) => photo.url);
  const series = (all || photos).map(presentPhoto).filter((photo) => photo.url);
  if (!usable.length) return null;
  const grid = el("div", { class: "k-gallery" });
  usable.forEach((photo) => {
    const index = series.findIndex((entry) => photoKey(entry) === photoKey(photo));
    const image = el("img", {
      class: "k-thumb",
      src: photo.thumbUrl || photo.url,
      alt: photoTag(photo) || "Bilde",
      loading: "lazy",
    });
    image.addEventListener("click", () => openPhotoViewer(index >= 0 ? series : usable, index >= 0 ? index : usable.indexOf(photo)));
    const text = [photoWhen(photo), photoTag(photo)].filter(Boolean).join(" · ");
    const place = showGpsInReport(project) ? gpsLabel(photo) : null;
    grid.append(el("figure", {}, [
      image,
      text || place ? el("figcaption", { class: "muted photo-meta" }, [
        text || null,
        text && place ? " · " : null,
        place ? mapAnchor(place) : null,
      ]) : null,
    ]));
  });
  return grid;
}

async function customerWorkPhotos() {
  if (!portalSectionVisible(project, "bilder")) return [];
  const items = mergedItems();
  const photosByItem = {};
  for (const item of items) {
    try {
      const photos = await loadVisible(collection(db, "projects", projectId, "items", item.id, "photos"));
      photosByItem[item.id] = photos.filter((photo) => !isTrashedPhoto(photo)).map((photo) => annotatePortalPhoto(photo, item));
    } catch (error) {
      console.error(error);
      photosByItem[item.id] = portalPhotos.get(item.id) || [];
    }
  }
  return orderedWorkPhotos(collectSharedPhotos({
    items,
    photosByItem,
    legacy: legacyAnnotated(),
  }));
}

function savePortalFile(blob, filename) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 4000);
}

async function loadPortalPhotoBlob(photo) {
  if (photo?.storagePath) {
    try {
      return await getBlob(ref(storage, photo.storagePath));
    } catch (error) {
      console.error(error);
    }
  }
  const response = await fetch(photo.url);
  if (!response.ok) throw new Error("bilde");
  return response.blob();
}

function protectPreview(node) {
  node.addEventListener("contextmenu", (event) => event.preventDefault());
  node.addEventListener("dragstart", (event) => event.preventDefault());
  node.setAttribute("draggable", "false");
}

async function watermarkedPreview(photo, label) {
  const src = displayUrl(photo.thumbUrl);
  if (!src) throw new Error("miniatyr");
  const image = await new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("bilde"));
    img.src = src;
  });
  const max = 480;
  const scale = Math.min(1, max / Math.max(image.naturalWidth || 1, image.naturalHeight || 1));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round((image.naturalWidth || 1) * scale));
  canvas.height = Math.max(1, Math.round((image.naturalHeight || 1) * scale));
  const ctx = canvas.getContext("2d");
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(-Math.PI / 6);
  ctx.font = "700 15px sans-serif";
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = "rgba(0,0,0,0.7)";
  ctx.fillStyle = "rgba(255,255,255,0.86)";
  const stepY = Math.max(92, Math.round(canvas.height / 2.2));
  const stepX = Math.max(210, Math.round(canvas.width / 2.1));
  for (let y = -canvas.height; y < canvas.height; y += stepY) {
    for (let x = -canvas.width; x < canvas.width; x += stepX) {
      ctx.strokeText(label, x, y);
      ctx.fillText(label, x, y);
    }
  }
  ctx.restore();
  canvas.className = "work-preview-photo";
  protectPreview(canvas);
  return canvas;
}

async function paintWorkPreview() {
  const slot = document.getElementById("work-report-preview");
  if (!slot || workReportOpen()) return;
  const label = previewWatermarkText();
  slot.replaceChildren(
    el("h3", {}, "Arbeidsrapport – forhåndsvisning"),
    el("p", { class: "muted" }, "Du får den ferdige rapporten i full kvalitet når prosjektet er avsluttet."),
  );
  for (const section of reportDetailSections({ ...(project || {}), reportText: portalReportText(project || {}) })) {
    slot.append(el("h3", {}, section.title), el("p", { class: "pre" }, section.text));
  }
  slot.append(el("p", {}, "Arbeidet ble utført i henhold til tilbud/avtale."));
  let photos = [];
  try {
    photos = await customerWorkPhotos();
  } catch (error) {
    console.error(error);
  }
  if (!slot.isConnected || workReportOpen()) return;
  for (const photo of photos) {
    const figure = el("figure", { class: "work-preview-figure" });
    try {
      figure.append(await watermarkedPreview(photo, label));
    } catch (error) {
      console.error(error);
      figure.append(el("p", { class: "muted" }, "Bildet kan ikke vises i forhåndsvisningen."));
    }
    const caption = [photoWhen(photo), photo.caption || photo.comment || ""].filter(Boolean).join(" · ");
    if (caption) figure.append(el("figcaption", { class: "muted" }, caption));
    slot.append(figure);
  }
  if (!slot.isConnected || workReportOpen()) return;
  slot.append(previewWatermark(label));
}

function previewWatermark(label) {
  const mark = el("div", { class: "work-preview-mark", "aria-hidden": "true" });
  for (let index = 0; index < 9; index += 1) mark.append(el("span", {}, label));
  return mark;
}

async function downloadWorkReport(kind) {
  if (!workReportOpen()) return;
  const status = document.getElementById("work-report-status");
  const say = (text) => {
    if (status) status.textContent = text;
  };
  say(kind === "zip" ? "Henter bildene…" : "Lager arbeidsrapport…");
  try {
    const photos = await customerWorkPhotos();
    const progress = (done, total) => say(`${kind === "zip" ? "Pakker bilder" : "Legger inn bilder"} ${done} av ${total}…`);
    if (kind === "zip") {
      const packed = await buildPhotoZip(photos, progress, loadPortalPhotoBlob);
      if (!packed.count) {
        say("Ingen bilder å laste ned.");
        return;
      }
      const safe = String(project?.name || "prosjekt").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 60);
      savePortalFile(packed.blob, `Bilder-${safe || "prosjekt"}.zip`);
      say(packed.skipped ? `${packed.skipped} bilder kunne ikke hentes.` : "Bildene er lastet ned.");
      return;
    }
    const built = await buildWorkReportPhotos(photos, progress, loadPortalPhotoBlob);
    const result = await generateWorkReportPdf({
      project,
      reportText: portalSectionVisible(project, "dokumentasjon") ? portalReportText(project) : "",
      reportSolution: portalSectionVisible(project, "dokumentasjon") ? String(project.reportSolution || "") : "",
      reportProducts: portalSectionVisible(project, "dokumentasjon") ? String(project.reportProducts || "") : "",
      dateRange: workDateRange(photos),
      photos: built.photos,
      skipped: built.skipped,
    });
    savePortalFile(result.blob, result.filename);
    say(built.skipped ? `Rapporten er klar. ${built.skipped} bilder kunne ikke hentes.` : "Arbeidsrapporten er lastet ned.");
  } catch (error) {
    console.error(error);
    say("Kunne ikke lage nedlastingen akkurat nå.");
  }
}

function reportGalleryPhotos() {
  const photosByItem = Object.fromEntries(portalPhotos);
  return sortPhotos(collectSharedPhotos({
    items: mergedItems(),
    photosByItem,
    legacy: legacyAnnotated(),
  }), "oldest").map(presentPhoto).filter((photo) => photo.url);
}

let galleryPageNumber = 1;

function galleryPager(view) {
  const bar = el("nav", { class: "k-pages", "aria-label": "Bildesider" });
  const prev = el("button", {
    type: "button",
    class: "btn btn-ghost",
    disabled: view.page <= 1 ? true : null,
  }, "Forrige");
  prev.addEventListener("click", (event) => {
    event.preventDefault();
    galleryPageNumber = view.page - 1;
    paintPortalPhotos({ anchor: true });
  });
  const next = el("button", {
    type: "button",
    class: "btn btn-ghost",
    disabled: view.page >= view.pages ? true : null,
  }, "Neste");
  next.addEventListener("click", (event) => {
    event.preventDefault();
    galleryPageNumber = view.page + 1;
    paintPortalPhotos({ anchor: true });
  });
  bar.append(prev);
  for (const label of galleryPageLabels(view.pages, view.page)) {
    if (label === "…") {
      bar.append(el("span", { class: "k-page-gap", "aria-hidden": "true" }, "…"));
      continue;
    }
    const page = Number(label);
    const button = el("button", {
      type: "button",
      class: "btn btn-ghost",
      "aria-current": page === view.page ? "page" : null,
    }, label);
    button.addEventListener("click", (event) => {
      event.preventDefault();
      galleryPageNumber = page;
      paintPortalPhotos({ anchor: true });
    });
    bar.append(button);
  }
  bar.append(next);
  return bar;
}

function appendPhotoGallery(host, photos, all) {
  const steps = demo()
    ? [...new Set(photos.map((photo) => String(photo.step || "").trim()).filter(Boolean))]
    : [];
  if (steps.length < 1) {
    const figures = portalFigures(photos, all);
    if (figures) host.append(figures);
    return;
  }
  const loose = photos.filter((photo) => !String(photo.step || "").trim());
  if (loose.length) {
    const figures = portalFigures(loose, all);
    if (figures) host.append(figures);
  }
  for (const step of steps) {
    host.append(el("h3", {}, step));
    host.append(el("p", { class: "muted demo-note" }, DEMO_SECTION_NOTES.bildesteg));
    const figures = portalFigures(photos.filter((photo) => String(photo.step || "").trim() === step), all);
    if (figures) host.append(figures);
  }
}

function reserveGalleryHeight(host, pageSize) {
  const grid = host.querySelector(".k-gallery");
  if (!grid) return;
  const columns = (window.innerWidth || 0) >= 720 ? 3 : 2;
  const rows = Math.ceil(Math.max(1, pageSize) / columns);
  const gap = 10;
  const width = grid.clientWidth || host.clientWidth || 320;
  const cell = Math.max(80, (width - gap * (columns - 1)) / columns);
  grid.style.minHeight = `${Math.round(rows * cell + (rows - 1) * gap)}px`;
}

function restoreGalleryPlace(host, beforeTop) {
  const top = host.getBoundingClientRect().top;
  if (beforeTop < 0 || beforeTop > window.innerHeight - 8) {
    window.scrollTo(0, Math.max(0, window.scrollY + top));
  } else {
    const delta = top - beforeTop;
    if (Math.abs(delta) > 1) window.scrollBy(0, delta);
  }
  const current = host.querySelector(".k-pages [aria-current='page']");
  current?.focus({ preventScroll: true });
}

function paintFdvPhotos() {
  const slot = document.getElementById("fdv-photos");
  if (!slot) return;
  const photos = fdvPhotosForReport(reportGalleryPhotos());
  slot.replaceChildren();
  if (!photos.length) {
    slot.append(el("p", { class: "muted" }, "Ingen FDV-bilder ennå."));
    return;
  }
  const figures = portalFigures(photos, photos);
  if (figures) slot.append(figures);
}

function paintPortalPhotos(options = {}) {
  const flat = portalFlat();
  const photosOn = portalSectionVisible(project, "bilder");
  const gallery = photosOn ? reportGalleryPhotos() : [];
  const pageSize = galleryPageSize(window.innerWidth || 0);
  const view = galleryPage(gallery, galleryPageNumber, pageSize);
  galleryPageNumber = view.page;
  const galleryKeys = new Set(gallery.map(photoKey));
  const host = document.getElementById("seksjon-bilder");
  const beforeTop = options.anchor && host ? host.getBoundingClientRect().top : null;
  if (host) {
    host.hidden = !photosOn || (gallery.length === 0 && !demo());
    host.replaceChildren(el("h2", {}, "Bilder"));
    if (demo()) host.append(el("p", { class: "muted demo-note" }, DEMO_SECTION_NOTES.bilder));
    appendPhotoGallery(host, view.photos, gallery);
    reserveGalleryHeight(host, pageSize);
    if (galleryShowsPager(gallery.length, pageSize)) host.append(galleryPager(view));
    if (beforeTop != null) restoreGalleryPlace(host, beforeTop);
  }
  paintFdvPhotos();
  const shown = new Set(gallery.map(photoKey));
  for (const [itemId, photos] of portalPhotos) {
    const media = document.getElementById(`media-${itemId}`);
    const card = document.getElementById(`item-${itemId}`);
    if (!media) continue;
    const item = mergedItems().find((entry) => entry.id === itemId);
    media.replaceChildren();
    if (photosOn) {
      const keep = photos.filter((photo) => (
        !galleryKeys.has(photoKey(photo))
        && (shown.has(photoKey(photo)) || customerOwnPending(photo, uid))
      ));
      const figures = portalFigures(keep, gallery);
      if (figures) media.append(figures);
    }
    if (card && item) card.hidden = redundantPhotoItem(item, flat);
  }
  fillPortalNav(document.getElementById("portal-nav"));
}

async function hydrate(item) {
  const generation = portalGeneration;
  if (!item?.id) return;
  const media = document.getElementById(`media-${item.id}`);
  const comments = document.getElementById(`comments-${item.id}`);
  if (media) media.dataset.loaded = "1";
  try {
    const photos = await loadVisible(collection(db, "projects", projectId, "items", item.id, "photos"));
    if (generation !== portalGeneration) return;
    portalPhotos.set(item.id, photos.filter((photo) => !isTrashedPhoto(photo)).map((photo) => annotatePortalPhoto(photo, item)));
    paintPortalPhotos();
    if (!comments || comments.dataset.loaded) return;
    comments.dataset.loaded = "1";
    const thread = await loadVisible(collection(db, "projects", projectId, "items", item.id, "comments"));
    if (generation !== portalGeneration) return;
    for (const comment of thread.filter((entry) => customerVisibleContent(entry, uid))) {
      comments.append(el("div", { class: "comment" }, [
        el("small", {}, `${comment.source === "kunde" ? "Deg" : "Einar"} · ${formatWhen(comment.createdAt)}${comment.approved === false ? " · Einar ser på den" : ""}`),
        el("p", { class: "pre" }, comment.text || ""),
      ]));
    }
  } catch (error) {
    console.error(error);
  }
}

async function loadVisible(col) {
  const [open, mine] = await Promise.all([
    getDocs(query(col, where("approved", "==", true))),
    getDocs(query(col, where("createdBy", "==", uid))),
  ]);
  const map = new Map();
  open.forEach((docSnap) => map.set(docSnap.id, { id: docSnap.id, ...docSnap.data() }));
  mine.forEach((docSnap) => map.set(docSnap.id, { id: docSnap.id, ...docSnap.data() }));
  return [...map.values()].filter((record) => customerVisibleContent(record, uid));
}

function submissionForm() {
  const knownName = normalizedCustomerName(project?.customerName);
  const identity = projectIdentityText(project);
  const name = knownName
    ? null
    : el("input", { type: "text", maxlength: "79", placeholder: "Ditt navn" });
  const title = el("input", { type: "text", maxlength: "140", placeholder: "F.eks. bilder fra kjelleren før arbeidet" });
  const text = el("textarea", { rows: "4", maxlength: "4000", placeholder: "F.eks. fukt i hjørnet, eller hva tegningen viser" });
  const files = el("input", { type: "file", accept: "image/*", multiple: true });
  const status = el("p", { class: "muted", hidden: true });
  const submit = el("button", { class: "btn btn-primary btn-block", type: "submit" }, "Send inn");
  const form = el("form", { class: "k-stack" }, [
    identity ? el("p", { class: "project-identity" }, identity) : null,
    name ? field("Navn", name) : null,
    field("Overskrift", title),
    field("Beskrivelse", text),
    mic(text),
    field("Bilder", files),
    submit,
    status,
  ]);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (previewMode || demo()) return;
    const chosen = [...(files.files || [])].slice(0, 8);
    if (!text.value.trim() && !title.value.trim() && !chosen.length) {
      status.hidden = false;
      status.textContent = "Skriv en tekst eller legg ved et bilde.";
      return;
    }
    submit.disabled = true;
    status.hidden = false;
    status.textContent = "Sender…";
    try {
      const refItem = await addDoc(collection(db, "projects", projectId, "items"), {
        kind: "kunde",
        title: title.value.trim(),
        text: text.value.trim(),
        approved: false,
        source: "kunde",
        createdBy: uid,
        authorName: (knownName || name?.value || "Kunde").trim().slice(0, 79) || "Kunde",
        createdAt: serverTimestamp(),
      });
      for (let index = 0; index < chosen.length; index++) {
        status.textContent = `Laster opp bilde ${index + 1} av ${chosen.length}…`;
        await uploadPhoto(refItem.id, chosen[index], index);
      }
      form.reset();
      notice = "Takk. Det vises her med en gang, og i rapporten når Einar har lagt det inn.";
      document.activeElement?.blur?.();
      render();
    } catch (error) {
      console.error(error);
      status.textContent = "Noe ble ikke sendt. Prøv igjen.";
    } finally {
      submit.disabled = false;
    }
  });
  return form;
}

function ratingForm() {
  let stars = 0;
  const starRow = el("div", { class: "stars" });
  for (let value = 1; value <= 5; value++) {
    const button = el("button", { type: "button", "aria-label": `${value} av 5` }, "★");
    button.addEventListener("click", () => {
      stars = value;
      [...starRow.children].forEach((node, index) => node.setAttribute("aria-pressed", index < value ? "true" : "false"));
    });
    starRow.append(button);
  }
  const text = el("textarea", { rows: "3", maxlength: "2000", placeholder: "Hvordan ble resultatet?" });
  const files = el("input", { type: "file", accept: "image/*", multiple: true });
  const status = el("p", { class: "muted", hidden: true });
  const submit = el("button", { class: "btn btn-primary btn-block", type: "submit" }, "Send vurdering");
  const form = el("form", { class: "k-stack" }, [
    el("p", {}, "Hvor fornøyd er du?"),
    starRow,
    field("Kommentar", text),
    mic(text),
    field("Bilder av resultatet, hvis du vil", files),
    submit,
    status,
  ]);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (previewMode || demo()) return;
    if (!stars) {
      status.hidden = false;
      status.textContent = "Velg antall stjerner.";
      return;
    }
    submit.disabled = true;
    status.hidden = false;
    status.textContent = "Sender…";
    try {
      const chosen = [...(files.files || [])].slice(0, 6);
      const refItem = await addDoc(collection(db, "projects", projectId, "items"), {
        kind: "vurdering",
        title: "",
        text: text.value.trim(),
        stars,
        approved: false,
        source: "kunde",
        createdBy: uid,
        authorName: "Kunde",
        createdAt: serverTimestamp(),
      });
      for (let index = 0; index < chosen.length; index++) await uploadPhoto(refItem.id, chosen[index], index);
      form.reset();
      stars = 0;
      [...starRow.children].forEach((node) => node.setAttribute("aria-pressed", "false"));
      notice = "Takk. Vurderingen vises offentlig først når Einar har lagt den ut.";
      document.activeElement?.blur?.();
      render();
    } catch (error) {
      console.error(error);
      status.textContent = "Vurderingen ble ikke sendt. Prøv igjen.";
    } finally {
      submit.disabled = false;
    }
  });
  return form;
}

async function uploadPhoto(itemId, file, index) {
  if (previewMode || demo()) return;
  const blob = await compressImage(file);
  const filename = `kunde-${Date.now()}-${index}.jpg`;
  const storagePath = `projects/${projectId}/media/${filename}`;
  const storageRef = ref(storage, storagePath);
  await uploadBytes(storageRef, blob, { contentType: "image/jpeg" });
  const url = await getDownloadURL(storageRef);
  await addDoc(collection(db, "projects", projectId, "items", itemId, "photos"), {
    url,
    storagePath,
    caption: "",
    approved: false,
    source: "kunde",
    createdBy: uid,
    createdAt: serverTimestamp(),
  });
}

function mic(textarea) {
  if (!canSpeak()) return null;
  const button = el("button", { type: "button", class: "btn btn-ghost" }, "Tale");
  button.addEventListener("click", async () => {
    try {
      await dictate((spoken) => {
        const base = textarea.value || "";
        const spacer = base && !/\s$/.test(base) ? " " : "";
        textarea.value = `${base}${spacer}${spoken}`;
      });
    } catch (error) {
      console.error(error);
      alert("Tale til tekst virket ikke. Sjekk mikrofontillatelse.");
    }
  });
  return button;
}

function approvalNote(item) {
  if (!item.approvalRequested) return null;
  if (item.approvalStatus !== "godkjent" && item.approvalStatus !== "avslatt") return null;
  return el("p", { class: "notice" }, approvalLine(item));
}

function offerCard(item) {
  const status = offerStatus(item);
  const alternatives = item.alternatives || [];
  const chosen = chosenAlternative(item);
  const body = [
    el("h3", {}, item.title || offerTypeLabel(item.kind)),
    el("p", { class: "muted" }, `${offerTypeLabel(item.kind)} · ${customerOfferStatusLabel(status)}`),
    item.text ? el("p", { class: "pre" }, item.text) : null,
  ];
  if (alternatives.length) {
    const choices = el("div", { class: "choices" });
    for (const alternative of alternatives) {
      const agreed = status === "godkjent" && chosen?.id === alternative.id;
      choices.append(el("div", { class: "choice" }, [
        el("span", {}, [
          el("strong", {}, alternativeHeading(alternative)),
          agreed ? el("span", { class: "pill pill-ok" }, "Avtalt") : null,
          alternative.description ? el("span", { class: "muted" }, alternative.description) : null,
          el("span", {}, alternativePriceText(alternative)),
        ]),
      ]));
    }
    body.push(choices);
  }
  body.push(approvalNote(item));
  const card = el("article", { class: "k-card", id: `item-${item.id}` }, body);
  card.append(el("div", { class: "k-stack", id: `media-${item.id}` }), el("div", { id: `comments-${item.id}` }));
  return card;
}

function mergedDocs() {
  const map = new Map();
  for (const item of approvedDocs) map.set(item.id, item);
  for (const item of ownDocs) map.set(item.id, item);
  return [...map.values()]
    .filter((item) => customerVisibleDocument(item))
    .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
}

function messageSection() {
  const list = el("div", { class: "thread" });
  if (!thread.length) list.append(el("p", { class: "muted" }, "Ingen meldinger ennå."));
  for (const message of thread) {
    const mine = message.sender === "customer";
    const src = displayUrl(message.imageUrl);
    list.append(el("article", { class: `bubble ${mine ? "bubble-customer" : "bubble-admin"}` }, [
      src ? el("img", { src, alt: "Bilde i meldingen" }) : null,
      message.text ? el("p", { class: "pre" }, message.text) : null,
      el("p", { class: "muted" }, `${mine ? "Deg" : "Einar A Børsheim"} · ${formatWhen(message.createdAt)}`),
    ]));
  }
  const input = el("textarea", { rows: "3", maxlength: "4000", placeholder: "Skriv til Einar" });
  const file = el("input", { type: "file", accept: "image/*" });
  const status = el("p", { class: "muted", hidden: true });
  const form = el("form", { class: "k-stack" }, [
    input,
    mic(input),
    field("Bilde, hvis du vil", file),
    el("button", { type: "submit", class: "btn btn-primary" }, "Send melding"),
    status,
  ]);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (previewMode || demo()) return;
    const text = input.value.trim();
    const chosen = file.files?.[0];
    if (!text && !chosen) return;
    form.querySelector("button").disabled = true;
    status.hidden = false;
    status.textContent = "Sender…";
    try {
      const payload = { text, sender: "customer", createdAt: serverTimestamp() };
      if (chosen) {
        const blob = await compressImage(chosen);
        const imagePath = `projects/${projectId}/media/melding-${Date.now()}.jpg`;
        const storageRef = ref(storage, imagePath);
        await uploadBytes(storageRef, blob, { contentType: "image/jpeg" });
        payload.imageUrl = await getDownloadURL(storageRef);
        payload.imagePath = imagePath;
      }
      await addDoc(collection(db, "projects", projectId, "messages"), payload);
      input.value = "";
      file.value = "";
      input.blur();
      status.textContent = "Sendt.";
    } catch (error) {
      console.error(error);
      status.textContent = "Meldingen ble ikke sendt.";
    } finally {
      form.querySelector("button").disabled = false;
    }
  });
  return el("section", { class: "k-card k-stack" }, [
    el("h2", {}, "Meldinger"),
    demo() ? el("p", { class: "muted demo-note" }, DEMO_SECTION_NOTES.meldinger) : null,
    el("p", { class: "muted" }, "Skriv direkte til Einar. Svar vises her."),
    list,
    form,
  ]);
}

function documentSection() {
  const docs = mergedDocs();
  const list = el("div", { class: "k-stack" });
  if (!docs.length) list.append(el("p", { class: "muted" }, "Ingen dokumenter ennå."));
  for (const item of docs) {
    const href = displayUrl(item.url);
    list.append(el("article", {}, [
      href ? el("a", { href, target: "_blank", rel: "noopener" }, item.name || "Dokument") : el("p", {}, item.name || "Dokument"),
      el("p", { class: "muted" }, [
        item.source === "customer" ? "Deg" : "Einar A Børsheim",
        formatWhen(item.createdAt),
        item.approved === false ? "Einar ser på det" : "",
      ].filter(Boolean).join(" · ")),
    ]));
  }
  const file = el("input", { type: "file", multiple: true });
  const status = el("p", { class: "muted", hidden: true });
  const form = el("form", { class: "k-stack" }, [
    field("Last opp tegning, tilbud eller annet", file),
    el("button", { type: "submit", class: "btn btn-ghost" }, "Send dokument"),
    status,
  ]);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (previewMode || demo()) return;
    const files = [...(file.files || [])];
    if (!files.length) return;
    form.querySelector("button").disabled = true;
    status.hidden = false;
    try {
      for (let index = 0; index < files.length; index += 1) {
        status.textContent = `Laster opp ${index + 1} av ${files.length}…`;
        const current = files[index];
        const safeName = String(current.name || "dokument").replace(/[\\/]/g, "-");
        const storagePath = `projects/${projectId}/documents/${Date.now()}-${index}-${safeName}`;
        const storageRef = ref(storage, storagePath);
        await uploadBytes(storageRef, current, { contentType: current.type || "application/octet-stream" });
        const url = await getDownloadURL(storageRef);
        await addDoc(collection(db, "projects", projectId, "documents"), {
          name: current.name || "Dokument",
          url,
          storagePath,
          approved: false,
          source: "customer",
          uploadedBy: uid,
          createdAt: serverTimestamp(),
        });
      }
      file.value = "";
      status.textContent = "Sendt. Einar ser på det før det vises som klart.";
    } catch (error) {
      console.error(error);
      status.textContent = "Dokumentet ble ikke sendt.";
    } finally {
      form.querySelector("button").disabled = false;
    }
  });
  return el("section", { class: "k-card k-stack" }, [
    el("h2", {}, "Dokumenter"),
    demo() ? el("p", { class: "muted demo-note" }, DEMO_SECTION_NOTES.dokumenter) : null,
    el("p", { class: "muted" }, "Tegninger, oppdateringer og tilbud. Det du laster opp venter til Einar har sett det."),
    list,
    form,
  ]);
}

function watchGps() {
  if (!showGpsInReport(project)) {
    stopGps?.();
    stopGps = null;
    if (gpsById.size) gpsById = new Map();
    return;
  }
  if (stopGps) return;
  stopGps = onSnapshot(collection(db, "projects", projectId, "photoGps"), (snap) => {
    gpsById = new Map(snap.docs.map((entry) => [entry.id, entry.data()]));
    paintPortalPhotos();
  }, (error) => console.error(error));
}

async function openPortalAccess(userId) {
  const accessRef = doc(db, "projects", projectId, "access", userId);
  const accessSnap = await getDoc(accessRef);
  if (portalAccessStep({ accessExists: accessSnap.exists(), token }) !== "create") return;
  try {
    await setDoc(accessRef, { token });
  } catch (error) {
    const again = await getDoc(accessRef);
    if (!again.exists()) throw error;
  }
}

function startPortal() {
  try {
    watchCost();
    watchPayments();
    watchGps();
    render();
    const items = collection(db, "projects", projectId, "items");
    onSnapshot(query(items, where("approved", "==", true)), (snap) => {
      approvedItems = snap.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
      render();
    });
    onSnapshot(query(items, where("createdBy", "==", uid)), (snap) => {
      ownItems = snap.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
      render();
    });
    onSnapshot(doc(db, "projects", projectId), (snap) => {
      if (!snap.exists()) return;
      project = { id: snap.id, ...snap.data() };
      watchCost();
      watchGps();
      render();
    });
    watchCost();
    onSnapshot(query(collection(db, "projects", projectId, "photos"), where("approved", "==", true)), (snap) => {
      legacyPhotos = snap.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
      render();
    });
    onSnapshot(query(collection(db, "projects", projectId, "documents"), where("approved", "==", true)), (snap) => {
      approvedDocs = snap.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
      render();
    });
    onSnapshot(query(collection(db, "projects", projectId, "documents"), where("source", "==", "customer")), (snap) => {
      ownDocs = snap.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
      render();
    });
    onSnapshot(query(
      collection(db, "projects", projectId, "hmsDocs"),
      where("visibleToCustomer", "==", true),
      where("trashed", "==", false),
    ), (snap) => {
      hmsDocs = snap.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
      render();
    }, (error) => console.error(error));
    onSnapshot(query(collection(db, "projects", projectId, "requests"), where("createdBy", "==", uid)), (snap) => {
      requests = snap.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
      requests.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      if (document.getElementById("request-slot")) paintRequests();
    }, (error) => console.error(error));
    onSnapshot(query(collection(db, "projects", projectId, "messages"), orderBy("createdAt", "asc")), (snap) => {
      thread = snap.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
      render();
    });
  } catch (error) {
    console.error(error);
  }
}

async function init() {
  if (!projectId || !token || portalAccessStep({ token }) === "missing") {
    show(viewError);
    return;
  }
  try {
    const cred = await signInAnonymously(auth);
    uid = cred.user.uid;
    await openPortalAccess(uid);
    const snap = await getDoc(doc(db, "projects", projectId));
    if (!snap.exists()) {
      show(viewError);
      return;
    }
    project = { id: snap.id, ...snap.data() };
    document.title = `${project.name || "Prosjekt"} | Einar A Børsheim`;
    show(viewProject);
  } catch (error) {
    console.error(error);
    show(viewError);
    return;
  }
  startPortal();
}

window.addEventListener("resize", () => {
  if (document.getElementById("seksjon-bilder")) paintPortalPhotos();
});

init();

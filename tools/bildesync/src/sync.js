import { appendFileSync, mkdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { PHOTO_AREA, isDemoProject, originalStoragePath, osloParts, planPhoto, projectIdFromPhotoPath, safeFolderName, storagePathFromUrl } from "./names.js";
import { needsDownload, selectDocuments } from "./docs.js";
import { placeDownloadedFile, reservedNames } from "./files.js";
import { loadState, saveState } from "./state.js";

const require = createRequire(import.meta.url);
const admin = require("firebase-admin");

const PROJECT_ID = "einar-borsheim-internkon-ee8b6";
const BUCKET = "einar-borsheim-internkon-ee8b6.firebasestorage.app";
const DEFAULT_KEY = "C:\\Users\\ebors\\.internkontroll\\bildesync-key.json";
const DEFAULT_DIR = "C:\\Users\\ebors\\Pictures\\Internkontroll";

function log(root, message) {
  const parts = osloParts(new Date());
  const stamp = `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`;
  appendFileSync(path.join(root, "bildesync.log"), `${stamp} ${message}\n`);
  console.log(message);
}

function readKey(keyPath) {
  let text;
  try {
    text = readFileSync(keyPath, "utf8");
  } catch {
    throw new Error(`Fant ikke nøkkelen (${keyPath}). Ingen innhold skrives ut.`);
  }
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || !parsed.client_email || !parsed.private_key) {
      throw new Error("ufullstendig");
    }
    return parsed;
  } catch {
    throw new Error(`Nøkkelen kunne ikke leses (${keyPath}). Ingen innhold skrives ut.`);
  }
}

function objectInfo(file) {
  const meta = file.metadata || {};
  return {
    name: file.name,
    generation: meta.generation != null && meta.generation !== "" ? String(meta.generation) : "",
    updated: meta.updated || meta.timeCreated || "",
  };
}

async function listPrefix(bucket, prefix) {
  const [files] = await bucket.getFiles({ prefix, autoPaginate: true });
  return files
    .filter((file) => file.name && file.name !== prefix && !file.name.endsWith("/"))
    .map(objectInfo);
}

async function readRevision(bucket, item) {
  if (item.generation || item.updated) {
    return { generation: String(item.generation || ""), updated: String(item.updated || "") };
  }
  const [meta] = await bucket.file(item.storagePath).getMetadata();
  return {
    generation: meta?.generation != null && meta.generation !== "" ? String(meta.generation) : "",
    updated: String(meta?.updated || meta?.timeCreated || ""),
  };
}

async function storeDocument({ bucket, dir, item, revision, state, stateFile }) {
  const stored = state.files.get(item.storagePath);
  const tempPath = path.join(dir, `.${Date.now()}-${Math.random().toString(16).slice(2)}.nedlasting`);
  mkdirSync(dir, { recursive: true });
  try {
    await bucket.file(item.storagePath).download({ destination: tempPath });
    const placed = placeDownloadedFile({
      dir,
      tempPath,
      displayName: item.name,
      storagePath: item.storagePath,
      previousName: stored?.localName || "",
      previousUpdated: stored?.updated || "",
    });
    state.files.set(item.storagePath, {
      generation: revision.generation,
      updated: revision.updated,
      localName: placed.fileName,
    });
    saveState(stateFile, state);
    return stored ? "update" : "new";
  } catch (error) {
    rmSync(tempPath, { force: true });
    throw error;
  }
}

async function main() {
  const root = process.env.BILDESYNC_DIR || DEFAULT_DIR;
  const keyPath = process.env.BILDESYNC_KEY || DEFAULT_KEY;
  try {
    mkdirSync(root, { recursive: true });
  } catch {
    console.error(`Klarte ikke å opprette mappen (${root}).`);
    process.exitCode = 1;
    return;
  }
  let downloaded = 0;
  let updated = 0;
  let skipped = 0;
  let errors = 0;
  try {
    const key = readKey(keyPath);
    if (!admin.apps.length) {
      admin.initializeApp({
        credential: admin.credential.cert(key),
        projectId: PROJECT_ID,
        storageBucket: BUCKET,
      });
    }
    const db = admin.firestore();
    const bucket = admin.storage().bucket();
    const projects = await db.collection("projects").get();
    const names = new Map();
    const demoIds = new Set();
    const reportHints = new Map();
    projects.forEach((doc) => {
      if (isDemoProject({ isDemo: doc.get("isDemo") })) {
        demoIds.add(doc.id);
        return;
      }
      names.set(doc.id, String(doc.get("name") || ""));
      const pdfPath = String(doc.get("pdfPath") || "").replace(/^\/+/, "");
      if (pdfPath) reportHints.set(doc.id, pdfPath);
    });
    const photos = await db.collectionGroup("photos").get();
    const stateFile = path.join(root, ".bildesync-state.json");
    const state = loadState(stateFile);
    const byFolder = new Map();
    for (const doc of photos.docs) {
      const data = doc.data() || {};
      const projectId = projectIdFromPhotoPath(doc.ref.path);
      const storagePath = originalStoragePath(data);
      if (!projectId || demoIds.has(projectId) || data.trashed === true || !storagePath || state.paths.has(storagePath)) {
        skipped += 1;
        continue;
      }
      const photoDir = path.join(root, safeFolderName(names.get(projectId), projectId), PHOTO_AREA);
      if (!byFolder.has(photoDir)) byFolder.set(photoDir, reservedNames(photoDir));
      const plan = planPhoto({
        photo: data,
        docPath: doc.ref.path,
        projectName: names.get(projectId),
        projectId,
        reserved: byFolder.get(photoDir),
      });
      if (plan.skip || state.paths.has(plan.storagePath)) {
        skipped += 1;
        continue;
      }
      const destination = path.join(photoDir, plan.fileName);
      const tempPath = path.join(photoDir, `.${Date.now()}-${Math.random().toString(16).slice(2)}.nedlasting`);
      try {
        mkdirSync(photoDir, { recursive: true });
        await bucket.file(plan.storagePath).download({ destination: tempPath });
        renameSync(tempPath, destination);
        state.paths.add(plan.storagePath);
        saveState(stateFile, state);
        downloaded += 1;
      } catch (error) {
        rmSync(tempPath, { force: true });
        errors += 1;
        log(root, `feil ${plan.storagePath}: ${error?.message || "ukjent feil"}`);
      }
    }
    for (const [projectId, projectName] of names) {
      const projectFolder = safeFolderName(projectName, projectId);
      let meta = [];
      try {
        const [docsSnap, hmsSnap] = await Promise.all([
          db.collection("projects").doc(projectId).collection("documents").get(),
          db.collection("projects").doc(projectId).collection("hmsDocs").get(),
        ]);
        meta = [...docsSnap.docs, ...hmsSnap.docs].map((entry) => {
          const data = entry.data() || {};
          return {
            name: data.name || "",
            trashed: data.trashed === true,
            storagePath: String(data.storagePath || storagePathFromUrl(data.url) || "").replace(/^\/+/, ""),
          };
        });
      } catch (error) {
        errors += 1;
        log(root, `feil dokumenter ${projectId}: ${error?.message || "ukjent feil"}`);
        continue;
      }
      let objects = [];
      try {
        const [documents, hms, reports] = await Promise.all([
          listPrefix(bucket, `projects/${projectId}/documents/`),
          listPrefix(bucket, `projects/${projectId}/hms/`),
          listPrefix(bucket, `projects/${projectId}/rapport/`),
        ]);
        objects = [...documents, ...hms, ...reports];
      } catch (error) {
        errors += 1;
        log(root, `feil filliste ${projectId}: ${error?.message || "ukjent feil"}`);
        const hint = reportHints.get(projectId);
        if (hint) objects = [{ name: hint }];
      }
      for (const item of selectDocuments({ meta, objects })) {
        const dir = path.join(root, projectFolder, ...item.area.split("/"));
        try {
          const revision = await readRevision(bucket, item);
          if (!needsDownload(state.files.get(item.storagePath), revision)) {
            skipped += 1;
            continue;
          }
          const result = await storeDocument({ bucket, dir, item, revision, state, stateFile });
          if (result === "update") updated += 1;
          else downloaded += 1;
        } catch (error) {
          errors += 1;
          log(root, `feil ${item.storagePath}: ${error?.message || "ukjent feil"}`);
        }
      }
    }
    log(root, `ferdig nye=${downloaded} oppdatert=${updated} hoppet=${skipped} feil=${errors}`);
    if (errors) process.exitCode = 1;
  } catch (error) {
    log(root, `stopp ${error?.message || "ukjent feil"}`);
    process.exitCode = 1;
  }
}

main();

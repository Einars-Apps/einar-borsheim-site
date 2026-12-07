import { appendFileSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { originalStoragePath, osloParts, planPhoto, projectIdFromPhotoPath, safeFolderName } from "./names.js";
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
  const line = `${stamp} ${message}\n`;
  appendFileSync(path.join(root, "bildesync.log"), line);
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

function reservedNames(dir) {
  const names = new Set();
  try {
    for (const name of readdirSync(dir)) names.add(name.toLowerCase());
  } catch {
    /* mappen lages før nedlasting */
  }
  return names;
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
    projects.forEach((doc) => {
      names.set(doc.id, String(doc.get("name") || ""));
    });
    const photos = await db.collectionGroup("photos").get();
    const stateFile = path.join(root, ".bildesync-state.json");
    const state = loadState(stateFile);
    const byFolder = new Map();
    for (const doc of photos.docs) {
      const data = doc.data() || {};
      const projectId = projectIdFromPhotoPath(doc.ref.path);
      const storagePath = originalStoragePath(data);
      if (!projectId || data.trashed === true || !storagePath || state.has(storagePath)) {
        skipped += 1;
        continue;
      }
      const folder = path.join(root, safeFolderName(names.get(projectId), projectId));
      if (!byFolder.has(folder)) byFolder.set(folder, reservedNames(folder));
      const plan = planPhoto({
        photo: data,
        docPath: doc.ref.path,
        projectName: names.get(projectId),
        projectId,
        reserved: byFolder.get(folder),
      });
      if (plan.skip || state.has(plan.storagePath)) {
        skipped += 1;
        continue;
      }
      const destination = path.join(root, plan.folder, plan.fileName);
      try {
        mkdirSync(path.dirname(destination), { recursive: true });
        await bucket.file(plan.storagePath).download({ destination });
        state.add(plan.storagePath);
        saveState(stateFile, state);
        downloaded += 1;
      } catch (error) {
        errors += 1;
        log(root, `feil ${plan.storagePath}: ${error?.message || "ukjent feil"}`);
      }
    }
    log(root, `ferdig nye=${downloaded} hoppet=${skipped} feil=${errors}`);
    if (errors) process.exitCode = 1;
  } catch (error) {
    log(root, `stopp ${error?.message || "ukjent feil"}`);
    process.exitCode = 1;
  }
}

main();

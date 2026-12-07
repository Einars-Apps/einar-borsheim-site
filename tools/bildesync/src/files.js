import { existsSync, mkdirSync, readdirSync, renameSync } from "node:fs";
import path from "node:path";
import { archiveFileName, documentFileName } from "./docs.js";
import { withCollision } from "./names.js";

export function reservedNames(dir) {
  const names = new Set();
  try {
    for (const name of readdirSync(dir)) {
      if (name.endsWith(".nedlasting")) continue;
      names.add(name.toLowerCase());
    }
  } catch {
    /* mappen lages før nedlasting */
  }
  return names;
}

export function placeDownloadedFile({
  dir,
  tempPath,
  displayName,
  storagePath,
  previousName = "",
  previousUpdated = "",
  now = new Date(),
}) {
  mkdirSync(dir, { recursive: true });
  const reserved = reservedNames(dir);
  reserved.delete(path.basename(tempPath).toLowerCase());
  let archived = "";
  if (previousName) {
    const current = path.join(dir, previousName);
    reserved.delete(previousName.toLowerCase());
    if (existsSync(current)) {
      archived = withCollision(archiveFileName(previousName, previousUpdated || now), reserved);
      renameSync(current, path.join(dir, archived));
    }
  }
  const fileName = withCollision(documentFileName(displayName, storagePath), reserved);
  const destination = path.join(dir, fileName);
  renameSync(tempPath, destination);
  return { fileName, archived, destination };
}

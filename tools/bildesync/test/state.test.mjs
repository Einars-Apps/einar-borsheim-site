import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { loadState, saveState } from "../src/state.js";

test("status leser og skriver bare lagringsstier", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "bildesync-"));
  const file = path.join(dir, ".bildesync-state.json");
  assert.equal(loadState(file).size, 0);
  assert.equal(loadState(path.join(dir, "tom.json")).size, 0);
  const paths = new Set(["projects/a/media/ett.jpg", "projects/a/media/to.jpg"]);
  saveState(file, paths);
  const again = loadState(file);
  assert.deepEqual([...again].sort(), [...paths].sort());
  const raw = JSON.parse(readFileSync(file, "utf8"));
  assert.deepEqual(Object.keys(raw), ["paths"]);
});

import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { loadState, saveState } from "../src/state.js";

test("status husker bildestier og dokumentversjoner", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "bildesync-"));
  const file = path.join(dir, ".bildesync-state.json");
  assert.equal(loadState(file).paths.size, 0);
  assert.equal(loadState(path.join(dir, "tom.json")).files.size, 0);
  const old = path.join(dir, "gammel.json");
  writeFileSync(old, JSON.stringify({ paths: ["projects/a/media/ett.jpg"] }));
  const legacy = loadState(old);
  assert.deepEqual([...legacy.paths], ["projects/a/media/ett.jpg"]);
  assert.equal(legacy.files.size, 0);
  const state = {
    paths: new Set(["projects/a/media/ett.jpg"]),
    files: new Map([
      ["projects/a/rapport/FDV.pdf", { generation: "9", updated: "2026-05-01T08:30:45.000Z", localName: "FDV.pdf" }],
    ]),
  };
  saveState(file, state);
  const again = loadState(file);
  assert.deepEqual([...again.paths], ["projects/a/media/ett.jpg"]);
  assert.equal(again.files.get("projects/a/rapport/FDV.pdf").generation, "9");
  assert.equal(again.files.get("projects/a/rapport/FDV.pdf").localName, "FDV.pdf");
  const raw = JSON.parse(readFileSync(file, "utf8"));
  assert.deepEqual(Object.keys(raw).sort(), ["files", "paths"]);
});

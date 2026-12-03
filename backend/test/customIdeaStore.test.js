import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { createCustomIdeaStore, MAX_DRAFTS } from "../lib/customIdeaStore.js";

const token = randomUUID();
const otherToken = randomUUID();
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "handydad-custom-store-"));
after(() => fs.rmSync(dir, { recursive: true, force: true }));

test("creates a private draft and survives reinitialization", () => {
  const state = path.join(dir, "persist.json");
  const first = createCustomIdeaStore(state).create("  reading nook  ", token);
  assert.equal(first.ok, true);
  assert.equal(first.idea.description, "reading nook");
  assert.equal(first.idea.status, "draft");
  assert.equal(first.idea.spaceCheck, null);
  assert.ok(!fs.readFileSync(state, "utf8").includes(token));
  assert.deepEqual(createCustomIdeaStore(state).get(first.idea.id, token), first.idea);
  assert.equal(createCustomIdeaStore(state).get(first.idea.id, otherToken), null);
  assert.equal(createCustomIdeaStore(state).get(first.idea.id), null);
  assert.equal(createCustomIdeaStore(state).get(randomUUID(), token), null);
  const second = createCustomIdeaStore(state).create("second idea", otherToken);
  assert.notEqual(first.idea.id, second.idea.id);
  assert.equal(createCustomIdeaStore(state).get(second.idea.id, token), null);
});

test("rejects invalid descriptions without creating state", () => {
  const state = path.join(dir, "invalid.json");
  for (const value of [null, undefined, 1, {}, " ", "x".repeat(1001)]) {
    assert.deepEqual(createCustomIdeaStore(state).create(value, token), { ok: false, code: "INVALID_DESCRIPTION" });
  }
  assert.equal(fs.existsSync(state), false);
});

test("corrupted state is not silently overwritten; inaccessible state fails closed", () => {
  const bad = path.join(dir, "bad.json");
  fs.writeFileSync(bad, "{broken");
  assert.throws(() => createCustomIdeaStore(bad).create("Valid idea", token));
  assert.equal(fs.readFileSync(bad, "utf8"), "{broken");
  assert.throws(() => createCustomIdeaStore(dir).create("Valid idea", token));
});

test("storage capacity is bounded", () => {
  const cap = path.join(dir, "full.json");
  fs.writeFileSync(cap, JSON.stringify(Array.from({ length: MAX_DRAFTS }, () => ({ id: randomUUID(), description: "draft", status: "draft", createdAt: new Date().toISOString(), browserTokenHash: "a".repeat(64), updatedAt: new Date().toISOString(), spaceCheck: null }))));
  assert.deepEqual(createCustomIdeaStore(cap).create("New idea", token), { ok: false, code: "CUSTOM_IDEAS_FULL" });
});


 test("one browser owns multiple drafts and can update a persisted snapshot", () => {
  const state = path.join(dir, "browser.json");
  const store = createCustomIdeaStore(state);
  const one = store.create("one", token).idea;
  const two = store.create("two", token).idea;
  store.create("other", otherToken);
  assert.deepEqual(store.list(token).map(i => i.id), [one.id, two.id]);
  const snapshot = { input: { projectId: "kid-backyard-sandbox", length_ft: 4, width_ft: 4, clearance_ft: 3 }, result: { flags: [], hasBlockingFlags: false }, savedAt: new Date().toISOString() };
  assert.equal(store.updateSpaceCheck(one.id, otherToken, snapshot), null);
  assert.deepEqual(store.updateSpaceCheck(one.id, token, snapshot).spaceCheck, snapshot);
  assert.deepEqual(createCustomIdeaStore(state).get(one.id, token).spaceCheck, snapshot);
  assert.equal(store.get(two.id, token).spaceCheck, null);
  assert.equal(store.create("invalid token", "abc").code, "INVALID_BROWSER_TOKEN");
});

import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { createCustomIdeaStore } from "../lib/customIdeaStore.js";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "handydad-custom-"));
const statePath = path.join(dir, "ideas.json");
process.env.CUSTOM_IDEAS_STATE_PATH = statePath;
process.env.CHALLENGE_STATE_PATH = path.join(dir, "challenge.json");
after(() => fs.rmSync(dir, { recursive: true, force: true }));
const { default: app } = await import("../server.js");

async function withServer(fn) {
  const server = app.listen(0);
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const request = async (route, options) => {
      const res = await fetch(base + route, options);
      return { status: res.status, body: await res.json(), headers: res.headers };
    };
    await fn(request);
  } finally { await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())); }
}
const token = randomUUID();
const otherToken = randomUUID();
const post = (description, browser = token, spaceCheck) => ({ method: "POST", headers: { "content-type": "application/json", Authorization: `Bearer ${browser}` }, body: JSON.stringify({ description, spaceCheck }) });
const get = (token) => ({ headers: { Authorization: `Bearer ${token}` } });

test("POST saves a draft; GET requires the browser token; store survives reinitialization", async () => {
  await withServer(async (request) => {
    const saved = await request("/api/ideas/custom", post("  Backyard reading nook  "));
    assert.equal(saved.status, 201);
    const { idea } = saved.body;
    assert.equal(idea.description, "Backyard reading nook");
    assert.equal(idea.status, "draft");
    assert.ok(Number.isFinite(Date.parse(idea.createdAt)));
    assert.equal(idea.spaceCheck, null);
    assert.equal(saved.body.retrievalToken, undefined);
    assert.equal(saved.headers.get("cache-control"), "no-store");
    assert.equal(saved.headers.get("location"), `/api/ideas/custom/${idea.id}`);
    assert.ok(!fs.readFileSync(statePath, "utf8").includes(token));
    assert.deepEqual(createCustomIdeaStore(statePath).get(idea.id, token), idea);
    const fetched = await request(`/api/ideas/custom/${idea.id}`, get(token));
    assert.equal(fetched.status, 200);
    assert.deepEqual(fetched.body, { idea });
    for (const opts of [{}, get(otherToken)]) {
      const denied = await request(`/api/ideas/custom/${idea.id}`, opts);
      assert.equal(denied.status, 404);
      assert.equal(denied.body.code, "CUSTOM_IDEA_NOT_FOUND");
    }
    const missing = await request(`/api/ideas/custom/${randomUUID()}`, get(token));
    assert.equal(missing.status, 404);
    const second = await request("/api/ideas/custom", post("Second draft", otherToken));
    assert.notEqual(second.body.idea.id, idea.id);
    assert.equal(second.body.retrievalToken, undefined);
    assert.equal((await request(`/api/ideas/custom/${second.body.idea.id}`, get(token))).status, 404);
    // Not exposed through catalog, matching or challenge APIs.
    const catalog = await request("/api/projects");
    assert.ok(!catalog.body.projects.some((p) => p.id === idea.id));
    assert.equal((await request(`/api/projects/${idea.id}`)).status, 404);
    const match = await request("/api/ideas/match", post("Backyard reading nook"));
    assert.ok(!match.body.matches.some((p) => p.projectId === idea.id));
    const challenge = await request("/api/challenge");
    assert.equal(challenge.body.submissions.length, 0);
  });
});

test("invalid and oversized descriptions are rejected", async () => {
  await withServer(async (request) => {
    for (const input of [undefined, null, 17, {}, " ", "x".repeat(1001)]) {
      const result = await request("/api/ideas/custom", post(input));
      assert.equal(result.status, 400);
      assert.equal(result.body.code, "INVALID_DESCRIPTION");
    }
  });
});

test("browser-owned listing, optional space check, and later update", async () => {
  await withServer(async request => {
    const input = { projectId: "kid-backyard-sandbox", length_ft: 2, width_ft: 4, clearance_ft: 1, obstacles: { hasUtilityLines: true } };
    const fit = await request("/api/dimension-fit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input) });
    assert.equal(fit.status, 200);
    assert.equal(fit.body.hasBlockingFlags, true);
    const saved = await request("/api/ideas/custom", post("Checked draft", token, { input, result: fit.body }));
    assert.equal(saved.status, 201);
    const { idea } = saved.body;
    assert.deepEqual(idea.spaceCheck.input, input);
    assert.deepEqual(idea.spaceCheck.result, fit.body);
    assert.deepEqual(createCustomIdeaStore(statePath).get(idea.id, token), idea);
    const list = await request("/api/ideas/custom", get(token));
    assert.equal(list.status, 200);
    assert.ok(list.body.ideas.some(x => x.id === idea.id));
    assert.ok(list.body.ideas.length >= 2);
    assert.ok(!(await request("/api/ideas/custom", get(otherToken))).body.ideas.some(x => x.id === idea.id));
    assert.equal((await request("/api/ideas/custom")).status, 400);
    const route = `/api/ideas/custom/${idea.id}/space-check`;
    const patch = (browser, spaceCheck) => ({ method: "PATCH", headers: { "content-type": "application/json", Authorization: `Bearer ${browser}` }, body: JSON.stringify({ spaceCheck }) });
    assert.equal((await request(route, patch(otherToken, null))).status, 404);
    assert.equal((await request(route, patch(token, { input, result: { flags: [], hasBlockingFlags: false } }))).status, 409);
    assert.equal((await request(route, patch(token, { input: { ...input, length_ft: -1 } }))).status, 400);
    assert.equal((await request(route, patch(token, { input: { ...input, projectId: idea.id } }))).status, 400);
    assert.deepEqual((await request(`/api/ideas/custom/${idea.id}`, get(token))).body.idea.spaceCheck, idea.spaceCheck);
    const updatedInput = { ...input, length_ft: 10, width_ft: 10, clearance_ft: 10, obstacles: {} };
    const updated = await request(route, patch(token, { input: updatedInput }));
    assert.equal(updated.status, 200);
    assert.deepEqual(updated.body.idea.spaceCheck.input, updatedInput);
    assert.equal(updated.body.idea.spaceCheck.result.hasBlockingFlags, false);
    assert.equal((await request(route, patch(token, null))).body.idea.spaceCheck, null);
    assert.equal((await request("/api/ideas/custom", post("invalid", token, { input: { ...input, length_ft: 0 } }))).status, 400);
    assert.equal((await request("/api/ideas/custom", post("wrong token", "abc"))).status, 400);
  });
});

test("POST uses a separate rate limiter", async () => {
  await withServer(async (request) => {
    let blocked;
    for (let i = 0; i < 32; i++) {
      const result = await request("/api/ideas/custom", post(" "));
      if (result.status === 429) { blocked = result; break; }
    }
    assert.equal(blocked?.status, 429);
    assert.ok(blocked.headers.get("retry-after"));
  });
});

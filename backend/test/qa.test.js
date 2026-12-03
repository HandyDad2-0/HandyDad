import test from "node:test";
import assert from "node:assert/strict";
import app from "../server.js";
import { answerQuestion } from "../lib/qa.js";
import { projects, projectsById } from "../lib/projectCatalog.js";
import { buildMaterialsResponse } from "../lib/projectsHandlers.js";

const projectId = "kid-backyard-sandbox";
const project = projectsById.get(projectId);
async function postQuestion(body) {
  const server = app.listen(0);
  try {
    const { port } = server.address();
    const response = await fetch(`http://127.0.0.1:${port}/api/qa/questions`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body)
    });
    return { status: response.status, body: await response.json() };
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

test("a question answerable from approved project data returns a sourced answer", async () => {
  const result = await postQuestion({ projectId, question: "What materials do I need?" });
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, {
    projectId, status: "verified",
    answer: "The approved catalog lists: 16 linear_ft of Framing 2x4; 16 linear_ft of Decking Boards; 1 box_100 of Deck Screws 2in; 4 each of Corner Brackets.",
    sources: [{ source: "data/seed-projects.json", projectId, field: "materials", label: "Approved materials list" }]
  });
});

test("a question outside approved data is honestly declined", async () => {
  const result = await postQuestion({ projectId, question: "Is this safe to build near a fence?" });
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, {
    projectId, status: "cannot_verify", answer: null,
    message: "This question cannot be verified from the approved HandyDad project data. Check applicable local requirements or a qualified professional for safety, structural, electrical, plumbing, or code decisions.", sources: []
  });
});

test("blank or wrong-type questions are rejected", async () => {
  for (const body of [{ projectId, question: "  " }, { projectId: 42, question: "Which screws?" }, {}]) {
    const result = await postQuestion(body);
    assert.equal(result.status, 400);
    assert.equal(result.body.code, "INVALID_QUESTION");
  }
});

test("unknown projects are rejected", async () => {
  const result = await postQuestion({ projectId: "missing", question: "What do I need?" });
  assert.equal(result.status, 404);
  assert.equal(result.body.code, "PROJECT_NOT_FOUND");
});

for (const [question, field] of [
  ["Which screws do I need?", "materials"],
  ["How long will this take?", "build_time_hours"],
  ["Can I finish this in a weekend?", "build_time_hours"],
  ["Is this suitable for beginners?", "skill_level"],
  ["How wide is it?", "footprint"],
  ["What safety notes are there?", "obstacles_relevant"],
  ["What is the budget?", "materials"]
]) {
  test(`HTTP Q&A: ${question}`, async () => {
    const { status, body } = await postQuestion({ projectId, question });
    assert.equal(status, 200);
    assert.equal(body.status, "verified");
    assert.ok(body.answer);
    assert.ok(body.sources.some((s) => s.projectId === projectId && s.field === field));
  });
}

test("build time is not confused with dimensions", () => {
  const result = answerQuestion(project, "How long will this take?");
  assert.match(result.answer, /2-3 hours/);
  assert.ok(!result.sources.some((s) => s.field === "footprint"));
});

test("budget for every approved project matches the existing engine", () => {
  for (const p of projects) {
    const result = answerQuestion(p, "How much does the wood cost?");
    assert.equal(result.status, "verified", p.id);
    for (const [tier, value] of Object.entries(buildMaterialsResponse(p).tiers)) {
      assert.ok(result.answer.includes(`${tier}: $${value.total.toFixed(2)}`));
    }
    assert.ok(result.sources.some((s) => s.source === "backend/materials-engine.js"));
  }
});

test("tools and unsupported questions do not become verified advice", async () => {
  for (const question of ["What tools do I need?", "Do I need a drill for wood?", "Can it support 500 pounds?", "Can I replace the beam?", "Do I need a permit?", "Is my yard safe?", "How do I install the hardware?", "What color should I paint it?"]) {
    const { status, body } = await postQuestion({ projectId, question });
    assert.equal(status, 200);
    assert.equal(body.status, "cannot_verify", question);
    assert.equal(body.answer, null);
    assert.deepEqual(body.sources, []);
    assert.match(body.message, /approved HandyDad project data/);
  }
});

test("safety information is catalog-limited and cites the utility rule", () => {
  const result = answerQuestion(project, "What safety notes are there?");
  assert.match(result.answer, /3 ft of clearance/);
  assert.match(result.answer, /not a safety assessment/);
  assert.match(result.answer, /Call 811/);
  assert.ok(result.sources.some((s) => s.source === "backend/dimension-fit-engine.js"));
});

test("missing or unpriceable data is not fabricated", () => {
  for (const [p, q] of [[{ ...project, materials: [] }, "What materials do I need?"], [{ ...project, materials: [] }, "Budget?"], [{ ...project, materials: [{ id: "bad", quantity: 1, tiered: true, category: "bad" }] }, "Budget?"], [{ ...project, build_time_hours: null }, "Build time?"], [{ ...project, skill_level: null }, "Skill level?"], [{ ...project, obstacles_relevant: null }, "Safety notes?"]]) {
    assert.equal(answerQuestion(p, q).status, "cannot_verify");
  }
});

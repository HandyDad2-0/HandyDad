import test from "node:test";
import assert from "node:assert/strict";
import { getProjectPhoto } from "./projectPhoto.js";

test("reads the { src, alt } shape used by the seed data", () => {
  const p = { name: "Sandbox", image: { src: "/images/projects/a.jpg", alt: "A sandbox" } };
  assert.deepEqual(getProjectPhoto(p), { src: "/images/projects/a.jpg", alt: "A sandbox" });
});

test("falls back to the project name when alt is missing or blank", () => {
  assert.equal(getProjectPhoto({ name: "Sandbox", image: { src: "/a.jpg" } }).alt, "Sandbox");
  assert.equal(getProjectPhoto({ name: "Sandbox", image: { src: "/a.jpg", alt: "  " } }).alt, "Sandbox");
});

test("still accepts a plain string path with an optional image_alt", () => {
  assert.deepEqual(getProjectPhoto({ name: "Bench", image: "/b.jpg", image_alt: "A bench" }), { src: "/b.jpg", alt: "A bench" });
  assert.equal(getProjectPhoto({ name: "Bench", image: "/b.jpg" }).alt, "Bench");
});

test("no image, an empty src, or odd data means no photo", () => {
  assert.equal(getProjectPhoto({ name: "X" }), null);
  assert.equal(getProjectPhoto({ name: "X", image: { src: "" } }), null);
  assert.equal(getProjectPhoto({ name: "X", image: 42 }), null);
  assert.equal(getProjectPhoto(null), null);
});

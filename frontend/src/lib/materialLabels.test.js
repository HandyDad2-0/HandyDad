import test from "node:test";
import assert from "node:assert/strict";
import { formatQuantity, formatCategory } from "./materialLabels.js";

test("known units read as plain language, with plurals", () => {
  assert.equal(formatQuantity(16, "linear_ft"), "16 linear ft");
  assert.equal(formatQuantity(1, "box_100"), "1 box of 100");
  assert.equal(formatQuantity(2, "box_100"), "2 boxes of 100");
  assert.equal(formatQuantity(4, "each"), "4 pieces");
  assert.equal(formatQuantity(1, "each"), "1 piece");
  assert.equal(formatQuantity(1, "gallon"), "1 gallon");
  assert.equal(formatQuantity(3, "gallon"), "3 gallons");
});

test("an unknown unit is shown without underscores instead of breaking", () => {
  assert.equal(formatQuantity(5, "square_ft"), "5 square ft");
});

test("categories are capitalised and underscores removed", () => {
  assert.equal(formatCategory("framing"), "Framing");
  assert.equal(formatCategory("hardware_extras"), "Hardware extras");
  assert.equal(formatCategory(undefined), "");
});

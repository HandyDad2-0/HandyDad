// Plain-language labels for the units and categories in the materials list,
// so people see "16 linear ft" instead of "16 linear_ft". Pure module (no
// JSON imports) so it runs under `node --test`.

const UNIT_LABELS = {
  linear_ft: { one: "linear ft", many: "linear ft" },
  box_100: { one: "box of 100", many: "boxes of 100" },
  each: { one: "piece", many: "pieces" },
  gallon: { one: "gallon", many: "gallons" },
};

export function formatQuantity(quantity, unit) {
  const labels = UNIT_LABELS[unit];
  if (!labels) return `${quantity} ${String(unit).replace(/_/g, " ")}`.trim();
  const word = quantity === 1 ? labels.one : labels.many;
  return word ? `${quantity} ${word}` : `${quantity}`;
}

export function formatCategory(category) {
  const text = String(category ?? "").replace(/_/g, " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

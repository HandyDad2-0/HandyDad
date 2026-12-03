import { readFileSync } from "node:fs";
import { checkFit } from "../dimension-fit-engine.js";

const projects = JSON.parse(readFileSync(new URL("../../data/seed-projects.json", import.meta.url), "utf8"));
const projectsById = new Map(projects.map((project) => [project.id, project]));

// Generous upper bounds on a residential yard/room — anything past these is
// almost certainly a bad input (unit confusion, typo) rather than a real
// space, so we reject with a clear error instead of silently computing on it.
const MAX_DIMENSION_FT = 1000;
const MAX_HEIGHT_FT = 200;

const OBSTACLE_FIELDS = ["sloped", "attachedToStructure", "hasTree", "hasFenceLine", "hasUtilityLines"];

function isValidDimension(value, max) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 && value <= max;
}

/**
 * POST /api/dimension-fit
 * Body: { projectId, length_ft, width_ft, clearance_ft, entered_height_ft?,
 *         setback_required_ft?, distance_to_property_line_ft?, obstacles? }
 * obstacles: { sloped?, attachedToStructure?, hasTree?, hasFenceLine?, hasUtilityLines? }
 * -> { flags, hasBlockingFlags } (see dimension-fit-engine.js for the shape of each flag)
 */
export function evaluateDimensionFit(body = {}) {
  body = body ?? {};
  const { projectId, length_ft, width_ft, clearance_ft, entered_height_ft, setback_required_ft, distance_to_property_line_ft, obstacles } = body;

  if (typeof projectId !== "string" || !projectId.trim()) {
    return { status: 400, body: {
      code: "INVALID_PROJECT_ID",
      message: "projectId must be a nonempty string.",
    } };
  }

  const project = projectsById.get(projectId);
  if (!project) {
    return { status: 404, body: {
      code: "PROJECT_NOT_FOUND",
      message: "The selected project was not found.",
    } };
  }

  const badFields = [];
  if (!isValidDimension(length_ft, MAX_DIMENSION_FT)) badFields.push("length_ft");
  if (!isValidDimension(width_ft, MAX_DIMENSION_FT)) badFields.push("width_ft");
  if (!isValidDimension(clearance_ft, MAX_DIMENSION_FT)) badFields.push("clearance_ft");

  if (badFields.length > 0) {
    return { status: 400, body: {
      code: "INVALID_DIMENSIONS",
      message: `length_ft, width_ft, and clearance_ft must each be a finite number greater than 0 and at most ${MAX_DIMENSION_FT} (invalid: ${badFields.join(", ")}).`,
      fields: badFields,
    } };
  }

  // entered_height_ft is only required when this project has a Rule 3
  // threshold to check it against — mirrors the frontend's needsHeight logic.
  const needsHeight = project.max_unassisted_height_ft != null;
  let heightFt = null;
  if (needsHeight) {
    if (!isValidDimension(entered_height_ft, MAX_HEIGHT_FT)) {
      return { status: 400, body: {
        code: "INVALID_HEIGHT",
        message: `This project needs entered_height_ft: a finite number greater than 0 and at most ${MAX_HEIGHT_FT}.`,
        fields: ["entered_height_ft"],
      } };
    }
    heightFt = entered_height_ft;
  } else if (entered_height_ft != null) {
    if (!isValidDimension(entered_height_ft, MAX_HEIGHT_FT)) {
      return { status: 400, body: {
        code: "INVALID_HEIGHT",
        message: `entered_height_ft must be a finite number greater than 0 and at most ${MAX_HEIGHT_FT}.`,
        fields: ["entered_height_ft"],
      } };
    }
    heightFt = entered_height_ft;
  }

  // Both are optional and independent of each other here - the engine only
  // runs the setback check when both end up present, same "validated if
  // supplied, never required" treatment as entered_height_ft above.
  if (setback_required_ft != null && !isValidDimension(setback_required_ft, MAX_DIMENSION_FT)) {
    return { status: 400, body: {
      code: "INVALID_SETBACK",
      message: `setback_required_ft must be a finite number greater than 0 and at most ${MAX_DIMENSION_FT}.`,
      fields: ["setback_required_ft"],
    } };
  }
  if (distance_to_property_line_ft != null && !isValidDimension(distance_to_property_line_ft, MAX_DIMENSION_FT)) {
    return { status: 400, body: {
      code: "INVALID_SETBACK",
      message: `distance_to_property_line_ft must be a finite number greater than 0 and at most ${MAX_DIMENSION_FT}.`,
      fields: ["distance_to_property_line_ft"],
    } };
  }

  const obstacleInput = obstacles ?? {};
  const badObstacleFields = OBSTACLE_FIELDS.filter(
    (field) => obstacleInput[field] != null && typeof obstacleInput[field] !== "boolean"
  );
  if (badObstacleFields.length > 0) {
    return { status: 400, body: {
      code: "INVALID_OBSTACLES",
      message: `obstacles fields must be booleans when present (invalid: ${badObstacleFields.join(", ")}).`,
      fields: badObstacleFields,
    } };
  }

  const result = checkFit(project, {
    length_ft,
    width_ft,
    clearance_ft,
    entered_height_ft: heightFt,
    setback_required_ft: setback_required_ft ?? null,
    distance_to_property_line_ft: distance_to_property_line_ft ?? null,
    sloped: obstacleInput.sloped ?? false,
    attachedToStructure: obstacleInput.attachedToStructure ?? false,
    hasTree: obstacleInput.hasTree ?? false,
    hasFenceLine: obstacleInput.hasFenceLine ?? false,
    hasUtilityLines: obstacleInput.hasUtilityLines ?? false,
  });

  return { status: 200, body: result };
}

// Keep the existing HTTP contract while allowing custom drafts to reuse validation.
export function handleDimensionFit(req, res) {
  const { status, body } = evaluateDimensionFit(req.body);
  return res.status(status).json(body);
}

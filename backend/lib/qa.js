import { projectsById } from "./projectCatalog.js";
import { buildMaterialsResponse } from "./projectsHandlers.js";

const SOURCE_FILE = "data/seed-projects.json";
const UNAVAILABLE = "This question cannot be verified from the approved HandyDad project data.";
const SAFETY_UNAVAILABLE = `${UNAVAILABLE} Check applicable local requirements or a qualified professional for safety, structural, electrical, plumbing, or code decisions.`;

function citation(project, field, label, source = SOURCE_FILE) {
  return { source, projectId: project.id, field, label };
}
function humanizeMaterial(id) {
  return id.replace(/-/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}
function cannotVerify(projectId, message = UNAVAILABLE) {
  return { projectId, status: "cannot_verify", answer: null, message, sources: [] };
}
function verified(project, answer, sources) {
  return { projectId: project.id, status: "verified", answer, sources };
}
const money = (amount) => `$${amount.toFixed(2)}`;

/** Answers from approved selected-project fields, never generated DIY advice. */
export function answerQuestion(project, rawQuestion) {
  const q = rawQuestion.toLowerCase().trim();
  const missing = (message) => cannotVerify(project.id, message);
  const source = (field, label, file) => citation(project, field, label, file);
  const answer = (text, sources) => verified(project, text, sources);

  // Never approve a site, modification, load, local regulation or installation.
  if (/\b(permits?|codes?|zoning|setbacks?|inspect(?:ion|or|ed)?|legal|electric\w*|wiring|plumb\w*|load[ -]?bearing|structural|support(?:s|ed|ing)?|weight|pounds?|lbs?|replace\w*|substitut\w*|modify|modification|attach\w*|anchoring|change.*(?:frame|post|beam))\b/.test(q) || /\b(?:is|would|will|can|could)\b.*\bsafe\b/.test(q) || /\b(?:my yard|my site|my space|near (?:a |the )?fence)\b/.test(q) && /\b(safe|safety|hazard|clearance)\b/.test(q)) {
    return missing(SAFETY_UNAVAILABLE);
  }
  if (/\b(how (?:do|should|can) i (?:install|cut|assemble|construct|dig|wire)|step.by.step|instructions?|cut list|exact (?:cuts?|measurements?|prices?))\b/.test(q)) return missing();
  // Explicit tool questions are not materials questions. No approved tool list
  // exists in the current schema; never infer tools from the bill of materials.
  if (/\b(tools?|equipment|saws?|drills?|hammers?|sanders?|wrenches?|screwdrivers?)\b/.test(q)) {
    return missing("The approved HandyDad project data does not include a tools list for this project.");
  }
  // Only catalog-level safety facts, not a claim that a real build is safe.
  if (/\b(safety|hazards?|risks?|precautions?|obstacles?|engineer(?:ing)?(?: review)?|utility lines?)\b/.test(q)) {
    if (!Array.isArray(project.obstacles_relevant) || typeof project.clearance_ft !== "number" || typeof project.engineer_review_required !== "boolean") return missing(SAFETY_UNAVAILABLE);
    const obstacles = project.obstacles_relevant.map((item) => item.replace(/_/g, " "));
    const notes = [`The catalog requires ${project.clearance_ft} ft of clearance.`, `Relevant obstacles: ${obstacles.length ? obstacles.join(", ") : "none listed"}.`, `The catalog ${project.engineer_review_required ? "flags engineering review as required" : "does not flag engineering review for the catalog design"}.`];
    const sources = [source("clearance_ft", "Approved clearance requirement"), source("obstacles_relevant", "Approved relevant obstacles"), source("engineer_review_required", "Approved engineering review flag")];
    if (Number.isFinite(project.max_unassisted_height_ft)) {
      notes.push(`The catalog's unassisted height threshold is ${project.max_unassisted_height_ft} ft.`);
      sources.push(source("max_unassisted_height_ft", "Approved height threshold"));
    }
    if (obstacles.includes("utility lines")) {
      notes.push("Call 811 (or your local utility locator) to get lines marked before you dig.");
      sources.push(source("OBSTACLE_NEXT_STEPS.utility_lines", "Approved utility-line guidance", "backend/dimension-fit-engine.js"));
    }
    notes.push("These are catalog requirements, not a safety assessment of your site or approval of a modification.");
    return answer(notes.join(" "), sources);
  }
  // Budget must precede material keywords (e.g. 'how much does wood cost?').
  if (/\b(costs?|price[sd]?|pricing|budget|expensive|cheap(?:er|est)?|afford\w*|dollars?)\b|\$/.test(q)) {
    try {
      const result = buildMaterialsResponse(project);
      if (result.source !== "computed") return missing("A computed material budget is not available in the approved HandyDad project data.");
      const totals = Object.entries(result.tiers);
      if (!totals.length || totals.some(([, tier]) => !Number.isFinite(tier.total))) return missing();
      return answer(`Estimated material totals: ${totals.map(([tier, value]) => `${tier}: ${money(value.total)}`).join("; ")}. These are catalog-based material estimates, not live quotes or total labor, tax, tool or delivery costs.`, [source("materials", "Approved bill of materials"), source("PRICE_CATALOG", "Maintained tier pricing", "backend/materials-engine.js"), source("FLAT_PRICES", "Maintained flat pricing", "backend/materials-engine.js")]);
    } catch {
      return missing("A computed material budget is not available in the approved HandyDad project data.");
    }
  }
  // Time before the generic 'long' dimension keyword.
  if (/\b(how long.*(?:take|build|finish|complete)|time|hours?|days?|weekends?|weeks?|duration)\b/.test(q)) {
    const hours = project.build_time_hours;
    if (!hours || !Number.isFinite(hours.min) || !Number.isFinite(hours.max)) return missing();
    return answer(`The approved catalog estimates ${hours.min}-${hours.max} hours of build time. Actual time may vary.`, [source("build_time_hours", "Approved estimated build time")]);
  }
  if (/\b(skill|difficulty|difficult|beginner\w*|intermediate|experience|first[ -]?timer|easy|hard)\b/.test(q)) {
    if (typeof project.skill_level !== "string" || !project.skill_level) return missing();
    return answer(`The approved catalog rates this project ${project.skill_level}.`, [source("skill_level", "Approved skill level")]);
  }
  if (/\b(materials?|lumber|wood|screws?|fasteners?|hardware|supply|supplies)\b/.test(q)) {
    if (!Array.isArray(project.materials) || !project.materials.length) return missing();
    const materials = project.materials.map((material) => `${material.quantity} ${material.unit} of ${humanizeMaterial(material.id)}`);
    return answer(`The approved catalog lists: ${materials.join("; ")}.`, [source("materials", "Approved materials list")]);
  }
  if (/\b(dimensions?|size|wide|width|long|length|footprint|clearance|space|fit)\b/.test(q)) {
    if (!project.footprint || !Number.isFinite(project.footprint.length_ft) || !Number.isFinite(project.footprint.width_ft) || !Number.isFinite(project.clearance_ft)) return missing();
    const { length_ft, width_ft } = project.footprint;
    return answer(`The approved catalog footprint is ${length_ft} ft by ${width_ft} ft, with ${project.clearance_ft} ft of required clearance. This does not verify fit for a specific site.`, [source("footprint", "Approved project footprint"), source("clearance_ft", "Approved clearance requirement")]);
  }
  if (/^(?:what is this project|what is (?:the|this) build|tell me about (?:this|the) project|describe (?:this|the) project)[?.!\s]*$/.test(q) && project.description) {
    return answer(project.description, [source("description", "Approved project description")]);
  }
  return missing();
}

export function handleQuestion(req, res) {
  const { projectId, question } = req.body ?? {};
  if (typeof projectId !== "string" || !projectId.trim() || typeof question !== "string" || !question.trim()) {
    return res.status(400).json({ code: "INVALID_QUESTION", message: "projectId and question must be nonempty strings." });
  }
  const project = projectsById.get(projectId);
  if (!project) {
    return res.status(404).json({ code: "PROJECT_NOT_FOUND", message: "The selected project was not found." });
  }
  return res.status(200).json(answerQuestion(project, question));
}

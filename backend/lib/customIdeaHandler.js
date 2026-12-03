import { isDeepStrictEqual } from "node:util";
import { createCustomIdeaStore, MAX_DESCRIPTION_LENGTH, isBrowserToken } from "./customIdeaStore.js";
import { evaluateDimensionFit } from "./dimensionFitHandler.js";

const object = v => v !== null && typeof v === "object" && !Array.isArray(v);
const fields = ["projectId", "length_ft", "width_ft", "clearance_ft", "entered_height_ft", "setback_required_ft", "distance_to_property_line_ft", "obstacles"];
const obstacleFields = ["sloped", "attachedToStructure", "hasTree", "hasFenceLine", "hasUtilityLines"];
const invalid = message => ({ status: 400, body: { code: "INVALID_SPACE_CHECK", message } });

// Reuse the existing approved-project check, never trust client-invented results.
function snapshotSpaceCheck(value) {
  if (value == null) return { snapshot: null };
  if (!object(value) || !object(value.input) || Object.keys(value).some(k => !["input", "result"].includes(k))) return invalid("spaceCheck must contain the dimension-fit input and optionally its result.");
  const input = value.input;
  if (Object.keys(input).some(k => !fields.includes(k)) || (input.obstacles != null && (!object(input.obstacles) || Object.keys(input.obstacles).some(k => !obstacleFields.includes(k))))) return invalid("spaceCheck input must match the dimension-fit API fields.");
  const evaluated = evaluateDimensionFit(input);
  if (evaluated.status !== 200) return invalid(evaluated.body.message);
  if (Object.hasOwn(value, "result") && !isDeepStrictEqual(value.result, evaluated.body)) {
    return { status: 409, body: { code: "SPACE_CHECK_CHANGED", message: "The result does not match the current dimension-fit rules. Run the space check again before saving." } };
  }
  return { snapshot: { input, result: evaluated.body, savedAt: new Date().toISOString() } };
}

export function createCustomIdeaHandlers(store = createCustomIdeaStore()) {
  const unavailable = res => res.status(503).json({ code: "CUSTOM_IDEAS_UNAVAILABLE", message: "Custom build storage is temporarily unavailable." });
  const notFound = res => res.status(404).json({ code: "CUSTOM_IDEA_NOT_FOUND", message: "Custom build not found or browser token invalid." });
  const invalidToken = res => res.status(400).json({ code: "INVALID_BROWSER_TOKEN", message: "Send the existing browser UUID as a Bearer token." });
  const tokenFrom = req => /^Bearer (\S+)$/i.exec(req.get("Authorization") ?? "")?.[1];
  return {
    saveCustomIdea(req, res) {
      res.set("Cache-Control", "no-store");
      const token = tokenFrom(req);
      if (!isBrowserToken(token)) return invalidToken(res);
      try {
        const { description, spaceCheck } = req.body ?? {};
        const checked = snapshotSpaceCheck(spaceCheck);
        if (checked.status) return res.status(checked.status).json(checked.body);
        const result = store.create(description, token, checked.snapshot);
        if (!result.ok) {
          if (result.code === "CUSTOM_IDEAS_FULL") return res.status(409).json({ code: result.code, message: "Custom build storage is full." });
          return res.status(400).json({ code: "INVALID_DESCRIPTION", message: `description must be a nonempty string of at most ${MAX_DESCRIPTION_LENGTH} characters.` });
        }
        res.location(`/api/ideas/custom/${result.idea.id}`);
        return res.status(201).json({ idea: result.idea });
      } catch { return unavailable(res); }
    },
    getCustomIdea(req, res) {
      res.set("Cache-Control", "no-store");
      try {
        const idea = store.get(req.params.id, tokenFrom(req));
        return idea ? res.json({ idea }) : notFound(res);
      } catch { return unavailable(res); }
    },
    listCustomIdeas(req, res) {
      res.set("Cache-Control", "no-store");
      const token = tokenFrom(req);
      if (!isBrowserToken(token)) return invalidToken(res);
      try { return res.json({ ideas: store.list(token) }); }
      catch { return unavailable(res); }
    },
    updateCustomIdeaSpaceCheck(req, res) {
      res.set("Cache-Control", "no-store");
      const token = tokenFrom(req);
      try {
        if (!store.get(req.params.id, token)) return notFound(res);
        if (!object(req.body) || !Object.hasOwn(req.body, "spaceCheck")) return res.status(400).json(invalid("spaceCheck is required (use null to clear it).").body);
        const checked = snapshotSpaceCheck(req.body.spaceCheck);
        if (checked.status) return res.status(checked.status).json(checked.body);
        const idea = store.updateSpaceCheck(req.params.id, token, checked.snapshot);
        return idea ? res.json({ idea }) : notFound(res);
      } catch { return unavailable(res); }
    },
  };
}

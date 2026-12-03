# Grounded Q&A coverage — Sprint 3

Owner: Nicholas Marshall

The existing `POST /api/qa/questions` contract remains unchanged. The selected project must exist in the approved seed catalog. No external model, live search or new dependencies are used.

| Question type | Approved source | Behavior |
| --- | --- | --- |
| Materials | `data/seed-projects.json` → `materials` | Catalog quantities and units |
| Tools | No tools field in current schema | `cannot_verify` with missing-list explanation; never infer from materials |
| Build time | `build_time_hours` | Estimated range in hours |
| Skill level | `skill_level` | Catalog difficulty label |
| Dimensions | `footprint`, `clearance_ft` | Catalog footprint and required clearance, not site fit |
| Budget | `materials`, `backend/materials-engine.js` (`PRICE_CATALOG`, `FLAT_PRICES`) | Existing `buildMaterialsResponse()` computed tier totals; no live quotes or extra costs |
| Safety notes | `clearance_ft`, `obstacles_relevant`, `engineer_review_required`, `max_unassisted_height_ft`; utility-line guidance in `backend/dimension-fit-engine.js` | Catalog constraints only, not a site-specific safety approval |
| Description | `description` | Catalog summary |
| Unsupported / site-specific / modifications / local codes | None sufficient | `cannot_verify`, null answer, empty sources, clear message |

All 18 catalog projects currently lack a dedicated approved tools list. Adding tools or additional project-specific safety notes requires content-owner approval and a schema update; no seed data is modified by this change. The current `engineer_review_required: false` flag does not certify a build as safe or exempt from regulations.

## API compatibility

Request: `{ "projectId": "kid-backyard-sandbox", "question": "How long will this take?" }`.

HTTP 200 returns `{ projectId, status: "verified", answer, sources }` or `{ projectId, status: "cannot_verify", answer: null, message, sources: [] }`. Source entries retain `{ source, projectId, field, label }`. HTTP 400 `INVALID_QUESTION` and HTTP 404 `PROJECT_NOT_FOUND` are unchanged. Existing clients can still display answers. The frontend currently may show a generic fallback rather than the backend's more specific message; UI changes are outside this backend task.

## Tests

From the repository root: `node --test backend/test/qa.test.js` and `npm test`. Tests cover each question type, all catalog budgets, missing data, source metadata, safety refusal and the existing API error contracts. The classifier is deterministic and not a general natural-language understanding system; unclear or unsupported questions should fall back rather than guess.

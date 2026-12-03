# Project Data Schema

Owner: Razee Nepal

## Why this doc exists

Three systems each need structured, per-project data:

- **Dimension-fit rules engine** (Anish, `docs/space-measurement.md`) — needs numeric footprint and clearance to compare against what the user enters.
- **Safety/complication flagging rules** (Austin, `docs/basic-safety-complication-flagging-rules.md`) — needs the same footprint/clearance fields, plus an obstacle list and an engineer-review flag.
- **Budget & Materials Engine** (Razee, `docs/budget-materials.md`) — needs an itemized Bill of Materials (BOM) per project.

The actual seed project content (`docs/initial-project-library-seed-projects.md`) has none of this in machine-readable form — footprint and clearance are one free-text cell ("4x4 ft, 3 ft clearance"), and cost is a hand-estimated $ range per tier rather than a computed one. All three engines were designed against a project record that doesn't exist yet in the content.

This doc proposes one canonical `Project` schema that all three engines read from, so nobody builds against a different shape of the same data.

## Proposed Schema

```json
{
  "id": "kid-backyard-sandbox",
  "name": "Backyard Sandbox",
  "category": "kid_structure",
  "skill_level": "beginner",
  "build_time_hours": { "min": 2, "max": 3 },

  "footprint": { "length_ft": 4, "width_ft": 4 },
  "clearance_ft": 3,

  "engineer_review_required": false,
  "max_unassisted_height_ft": null,

  "obstacles_relevant": ["slope", "tree"],

  "materials": [
    { "id": "framing-2x4", "category": "framing", "unit": "linear_ft", "quantity": 16, "tiered": true },
    { "id": "deck-screws-2in", "category": "fasteners", "unit": "box_100", "quantity": 1, "tiered": false }
  ],

  "description": "A framed, in-ground sandbox with a bench-style lid to keep debris and pets out overnight."
}
```

Field-by-field, and which system owns/reads it:

| Field | Type | Owner (fills it in) | Read by |
|---|---|---|---|
| `footprint.length_ft` / `width_ft` | number | content (Austin) | Anish's fit check, Austin's Rule 1 |
| `clearance_ft` | number | content (Austin) | Anish's fit check, Austin's Rule 2 |
| `engineer_review_required` | boolean | content (Austin) | Austin's Rule 3 |
| `max_unassisted_height_ft` | number \| null | content (Austin), only where relevant | Austin's Rule 3 |
| `obstacles_relevant` | array of `slope`\|`tree`\|`fence_line`\|`utility_lines` | content (Austin) | Austin's Rule 4 |
| `materials` | array (BOM, see `docs/budget-materials.md`) | Razee | Razee's tier-pricing engine |
| `skill_level`, `build_time_hours`, `category`, `description` | as today | content (Austin) | Project Library browse/filter (S-01), Project Detail (S-04) |
| `image.src` / `image.alt` | string / string | content (Austin) | Project Library and Project Detail screens (Shaket) |

`materials` is the only field this doc adds ownership of for Razee specifically — everything else in the footprint/clearance/obstacle group is content Austin already half-has (as prose) and just needs reshaped into numbers.

## What happens to Austin's hand-estimated budget ranges?

Right now each seed project has its own $ range per tier (e.g. Sandbox: $40–60 / $70–90 / $120–150). Once a project has a `materials` array, the tier-pricing engine computes that number instead — so the hand-estimated range becomes redundant with, and could drift from, the computed one.

Proposal: keep the hand-estimated range temporarily as a `budget_estimate_reference` field (clearly labeled as a rough sanity check, not the number the UI shows), and drop it once every seed project has a real `materials` array and the computed numbers are validated against it.

**Update (Sep 26, 2026):** All 8 seed projects now have a real `materials` array (Sprint 1). Running all 8 through the pricing engine, the computed totals diverge substantially from Austin's original `budget_estimate_reference` ranges — in most cases computed comes in lower, occasionally higher, with no consistent direction. This isn't a sign the new BOMs are wrong; the Simple Playhouse (the original, already-merged worked example) shows the same divergence Razee flagged when it was first built (computed pine total ~$97 vs. a $300–400 reference range). The estimate ranges were built without real pricing data, so treating them as ground truth doesn't make sense anymore now that computed numbers exist for every project. **Recommendation: drop `budget_estimate_reference` from the schema and let the UI show only the computed tier totals**, per the condition this doc already set for retiring it. Worth a quick team confirmation before removing the field from the data, since it affects what Austin's content shows.

## Applying this to the current 8 seed projects

Footprint and clearance convert directly from Austin's existing text (no new research needed, just reshaping):

| Project | length_ft | width_ft | clearance_ft |
|---|---|---|---|
| Backyard Sandbox | 4 | 4 | 3 |
| Kids' Picnic Table | 5 | 3 | 3 |
| A-Frame Swing Set | 8 | 10 | 6 |
| Simple Playhouse | 6 | 6 | 4 |
| Raised Garden Bed | 4 | 8 | 2 |
| Firewood Storage Rack | 6 | 2 | 2 |
| Compost Bin (3-bay) | 6 | 3 | 3 |
| Trash & Recycling Bin Corral | 4 | 3 | 3 |

`engineer_review_required`: none of the 8 seed projects involve an elevated deck, retaining wall, or structural tie-in, so all 8 are `false` in this first pass — worth Austin confirming since he owns project content.

`obstacles_relevant` and `materials`: these need a content decision per project (which obstacles genuinely apply, what's actually in each build) rather than a guess from the schema doc — flagged as open questions below, not filled in here for all 8.

**Update (Nov 4, 2026):** The library is now 18 projects. The 10 new entries come from `docs/Seed Project Library Expansion.docx` (dimensions, build times, skill levels, and reference budgets as written there), each with a full `materials` BOM. `obstacles_relevant` is now filled on every project, so nothing is left in `pending_fields`. Projects that involve digging (sandbox, swing set anchors, raised bed, hose post footing) all list `utility_lines`. All 18 remain `engineer_review_required: false` with no `max_unassisted_height_ft`. Content-specific safety rules (no latch on the toy box, lid stays on lidded storage, `utility_lines` on digging projects) are pinned by `backend/test/seedProjectSafety.test.js`.

**Update (Dec 2, 2026):** Every project now has an `image` field: `{ "src": "/images/projects/<id>.jpg", "alt": "..." }`. The file lives at `frontend/public/images/projects/<id>.<ext>`, which Vite serves at `/images/projects/...` in dev and copies into the build. `src` must be named after the project id (`.jpg`, `.jpeg`, `.png` or `.webp`), and `alt` is the screen-reader text, so it should describe what the photo actually shows. The same pass reviewed every description for accuracy (e.g. the balance beam is no longer called the cheapest build, since the hose holder post costs less).

## Validation

`backend/test/seedProjectsSchema.test.js` checks every project in `data/seed-projects.json` against this schema. Run it on its own with `npm run validate:seed` from the repo root (it also runs as part of `npm test`). Beyond field types, it enforces:

- every required field is present, and there are no unknown fields (catches typos like `skill_lvl`);
- `skill_level` is a level the R6 skill filter knows, and `build_time_hours.max` fits the longest R6 time filter (a week, 40 hrs), so every project shows up under some filter;
- beginner projects fit a weekend (16 hrs), so the time and skill tags don't contradict each other;
- every project has a non-empty `materials` BOM unless `materials` is listed in `pending_fields`, and `pending_fields` doesn't list a field that's already filled in;
- every project has an `image` with `src` named after its id and a nonempty `alt`, and the image file exists under `frontend/public/images/projects/`;
- `budget_estimate_reference` is present, since Project Detail still reads it (drop this rule if the field is retired);
- every BOM prices through the materials engine, and every project runs through the dimension-fit engine.

## Open questions

- Who actually reshapes the 8 seed projects into this schema — Austin (owns the content) or whoever needs it first? Proposing Austin, since `engineer_review_required` and `obstacles_relevant` require judgment calls about the actual builds that only the content owner can make confidently.
- Does `materials` get authored by hand per project, or does someone build a rough BOM-estimation helper (e.g. from footprint + category) to bootstrap all 8 at once and then hand-correct? Given only 8 projects, hand-authoring is probably faster than building a helper for this pass.
- Same open question `docs/budget-materials.md` already flags: does BOM quantity scale with a user's actual measured dimensions, or stay fixed to the seed library's footprint? This schema doesn't resolve that either — still proposing fixed-for-MVP.
- Format: is JSON (as shown here) the right format long-term, or should this become a database table once a backend exists? No backend yet, so JSON files under a `data/` folder are proposed as the interim format.

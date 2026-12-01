import ProjectPhoto from "../components/ProjectPhoto.jsx";
import { useMemo, useState } from "react";
import { projects, CATEGORY_LABELS, SKILL_LABELS } from "../data/projects.js";
import { filterProjects, hasActiveFilters, formatHours, describeFilters } from "../lib/libraryFilters.js";

export default function ProjectLibrary({ onSelectProject, onDescribeIdea }) {
  const [category, setCategory] = useState("all");
  const [time, setTime] = useState("all");
  const [skill, setSkill] = useState("all");

  const filtered = useMemo(
    () => filterProjects(projects, { category, time, skill }),
    [category, time, skill]
  );
  const filtersOn = hasActiveFilters({ category, time, skill });
  const fitNote = describeFilters({ time, skill });

  function clearFilters() {
    setCategory("all");
    setTime("all");
    setSkill("all");
  }

  return (
    <>
      <h1 className="sr-only">Project Library</h1>
      <div className="filter-bar">
        <div className="filter-group" role="group" aria-labelledby="filter-category">
          <span id="filter-category">Category</span>
          <div className="chip-row">
            <Chip active={category === "all"} onClick={() => setCategory("all")}>All Projects</Chip>
            <Chip active={category === "kid_structure"} onClick={() => setCategory("kid_structure")}>Kid Structures</Chip>
            <Chip active={category === "chore_easing"} onClick={() => setCategory("chore_easing")}>Chore-Easing</Chip>
          </div>
        </div>
        <div className="filter-group" role="group" aria-labelledby="filter-time">
          <span id="filter-time">How much time do you have?</span>
          <div className="chip-row">
            <Chip active={time === "all"} onClick={() => setTime("all")}>Any</Chip>
            <Chip active={time === "weekend"} onClick={() => setTime("weekend")}>A weekend</Chip>
            <Chip active={time === "week"} onClick={() => setTime("week")}>A week</Chip>
          </div>
        </div>
        <div className="filter-group" role="group" aria-labelledby="filter-skill">
          <span id="filter-skill">How much experience do you have?</span>
          <div className="chip-row">
            <Chip active={skill === "all"} onClick={() => setSkill("all")}>Any</Chip>
            <Chip active={skill === "beginner"} onClick={() => setSkill("beginner")}>First-Timer</Chip>
            <Chip active={skill === "intermediate"} onClick={() => setSkill("intermediate")}>Some Experience</Chip>
          </div>
        </div>
        {filtersOn && (
          <button type="button" className="clear-filters" onClick={clearFilters}>Clear filters</button>
        )}
      </div>

      <div className="idea-box">
        <div>
          <strong>Have something specific in mind?</strong>
          <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
            Describe what you want to build and we'll find similar projects.
          </div>
        </div>
        <button type="button" className="btn-secondary" onClick={onDescribeIdea}>Describe your idea</button>
      </div>

      <div className="main-content">
        <h2 style={{ marginBottom: 16, fontSize: 20 }} aria-live="polite" aria-atomic="true">
          {filtered.length} {filtered.length === 1 ? "project" : "projects"}
          {fitNote && <span className="result-note"> that {fitNote}</span>}
        </h2>
        {filtered.length > 0 && (
        <ul className="project-grid">
          {filtered.map((p) => (
            <li key={p.id} className="project-card">
              <ProjectPhoto project={p} className="project-photo" />
              <div className="project-card-body">
                <h3 style={{ fontSize: 16 }}>
                  <button className="card-link" onClick={() => onSelectProject(p.id)}>{p.name}</button>
                </h3>
                <div className="tag-row">
                  <span className={`tag ${p.category === "chore_easing" ? "chore" : ""}`}>
                    {CATEGORY_LABELS[p.category]}
                  </span>
                  <span className="tag">{formatHours(p.build_time_hours)}</span>
                </div>
                <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
                  {SKILL_LABELS[p.skill_level]}
                </div>
              </div>
            </li>
          ))}
        </ul>
        )}
        {filtered.length === 0 && (
          <div className="empty-note" role="status">
            <p>No projects match these filters yet.</p>
            <button type="button" className="btn-secondary" onClick={clearFilters}>Clear filters</button>
          </div>
        )}
      </div>
    </>
  );
}

function Chip({ active, onClick, children }) {
  return (
    <button className={`chip ${active ? "active" : ""}`} aria-pressed={active} onClick={onClick}>
      {children}
    </button>
  );
}

import { useState } from "react";

// Shows a project's photo, or a labelled placeholder when there isn't one yet
// (or the file fails to load). Expects the seed data to carry `image` (a path
// or URL) and, ideally, `image_alt`. Without `image_alt`, the project name is
// used so the photo is never announced as an unlabelled image.
export default function ProjectPhoto({ project, className }) {
  const [failed, setFailed] = useState(false);
  const src = typeof project.image === "string" && project.image.trim() ? project.image : null;

  if (!src || failed) {
    return (
      <div className={`${className} photo-placeholder`} role="img" aria-label={`No photo yet for ${project.name}`}>
        <span aria-hidden="true">{project.name}</span>
      </div>
    );
  }

  return (
    <img
      className={`${className} photo-img`}
      src={src}
      alt={project.image_alt || project.name}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

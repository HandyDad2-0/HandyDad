import { useState } from "react";
import { getProjectPhoto } from "../lib/projectPhoto.js";

// Shows a project's photo, or a labelled placeholder when there isn't one
// (or the file fails to load). The seed data carries image: { src, alt }; with
// no alt text the project name is used so the photo is never unlabelled.
export default function ProjectPhoto({ project, className }) {
  const [failed, setFailed] = useState(false);
  const photo = getProjectPhoto(project);

  if (!photo || failed) {
    return (
      <div className={`${className} photo-placeholder`} role="img" aria-label={`No photo yet for ${project.name}`}>
        <span aria-hidden="true">{project.name}</span>
      </div>
    );
  }

  return (
    <img
      className={`${className} photo-img`}
      src={photo.src}
      alt={photo.alt}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

// Reads a project's photo from the seed data. The data stores it as
// image: { src, alt }; a plain string path (with optional image_alt) is also
// accepted so older data keeps working. Returns null when there is no usable
// image, so the screen can show a labelled placeholder instead.
export function getProjectPhoto(project) {
  const image = project && project.image;
  if (image && typeof image === "object") {
    const src = typeof image.src === "string" ? image.src.trim() : "";
    if (!src) return null;
    const alt = typeof image.alt === "string" && image.alt.trim() ? image.alt.trim() : project.name;
    return { src, alt };
  }
  if (typeof image === "string" && image.trim()) {
    const alt = typeof project.image_alt === "string" && project.image_alt.trim() ? project.image_alt.trim() : project.name;
    return { src: image.trim(), alt };
  }
  return null;
}

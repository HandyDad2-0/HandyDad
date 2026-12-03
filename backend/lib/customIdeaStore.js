import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID, createHash, timingSafeEqual } from "node:crypto";

export const MAX_DESCRIPTION_LENGTH = 1000;
export const MAX_DRAFTS = 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const TOKEN = /^[a-f0-9]{64}$/;
export const isBrowserToken = token => typeof token === "string" && UUID.test(token);
const defaultPath = fileURLToPath(new URL("../data/custom-ideas.json", import.meta.url));
const hash = (token) => createHash("sha256").update(token).digest("hex");
const publicIdea = ({ id, description, status, createdAt, updatedAt, spaceCheck }) => ({ id, description, status, createdAt, updatedAt, spaceCheck });
const owns = (idea, token) => timingSafeEqual(Buffer.from(idea.browserTokenHash, "hex"), Buffer.from(hash(token), "hex"));
function validSnapshot(value) {
  if (value === null) return true;
  return Boolean(value && value.input && typeof value.input.projectId === "string" && value.result &&
    typeof value.result.hasBlockingFlags === "boolean" && Array.isArray(value.result.flags) &&
    value.result.flags.every(flag => flag && [flag.rule, flag.severity, flag.text, flag.nextStep].every(v => typeof v === "string")) &&
    typeof value.savedAt === "string" && Number.isFinite(Date.parse(value.savedAt)));
}

/** Single-process store; reads fail closed if the file is corrupt. */
export function createCustomIdeaStore(statePath = process.env.CUSTOM_IDEAS_STATE_PATH || defaultPath) {
  function load() {
    let raw;
    try { raw = fs.readFileSync(statePath, "utf8"); }
    catch (error) { if (error.code === "ENOENT") return []; throw error; }
    const data = JSON.parse(raw);
    if (!Array.isArray(data) || data.some((idea) => !idea || !UUID.test(idea.id) || typeof idea.description !== "string" || !TOKEN.test(idea.browserTokenHash) || idea.status !== "draft" || typeof idea.createdAt !== "string" || typeof idea.updatedAt !== "string" || !validSnapshot(idea.spaceCheck)) || new Set(data.map((idea) => idea.id)).size !== data.length) {
      throw new Error("Invalid custom idea state");
    }
    return data;
  }
  function save(data) {
    fs.mkdirSync(path.dirname(statePath), { recursive: true });
    const temp = `${statePath}.${randomUUID()}.tmp`;
    let fd;
    try {
      fd = fs.openSync(temp, "wx", 0o600);
      fs.writeFileSync(fd, JSON.stringify(data, null, 2) + "\n");
      fs.fsyncSync(fd);
      fs.closeSync(fd);
      fd = undefined;
      fs.renameSync(temp, statePath);
    } finally {
      if (fd !== undefined) fs.closeSync(fd);
      if (fs.existsSync(temp)) fs.unlinkSync(temp);
    }
  }
  return {
    create(description, token, spaceCheck = null) {
      if (!isBrowserToken(token)) return { ok: false, code: "INVALID_BROWSER_TOKEN" };
      if (typeof description !== "string" || !description.trim() || description.trim().length > MAX_DESCRIPTION_LENGTH) return { ok: false, code: "INVALID_DESCRIPTION" };
      if (!validSnapshot(spaceCheck)) return { ok: false, code: "INVALID_SPACE_CHECK" };
      const ideas = load();
      if (ideas.length >= MAX_DRAFTS) return { ok: false, code: "CUSTOM_IDEAS_FULL" };
      const now = new Date().toISOString();
      const idea = { id: randomUUID(), description: description.trim(), status: "draft", createdAt: now, updatedAt: now, spaceCheck, browserTokenHash: hash(token) };
      ideas.push(idea);
      save(ideas);
      return { ok: true, idea: publicIdea(idea) };
    },
    get(id, token) {
      if (typeof id !== "string" || !UUID.test(id) || !isBrowserToken(token)) return null;
      const idea = load().find((item) => item.id === id);
      if (!idea || !owns(idea, token)) return null;
      return publicIdea(idea);
    },
    list(token) {
      if (!isBrowserToken(token)) return null;
      return load().filter(idea => owns(idea, token)).map(publicIdea);
    },
    updateSpaceCheck(id, token, spaceCheck) {
      if (!isBrowserToken(id) || !isBrowserToken(token) || !validSnapshot(spaceCheck)) return null;
      const ideas = load();
      const idea = ideas.find(item => item.id === id && owns(item, token));
      if (!idea) return null;
      idea.spaceCheck = spaceCheck;
      idea.updatedAt = new Date().toISOString();
      save(ideas);
      return publicIdea(idea);
    },
  };
}

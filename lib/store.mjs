/**
 * Local store for .dsh-novel-punctuation/. No other plugin directory is
 * ever touched. Writes are atomic; corrupt JSON is skipped, not fatal.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { DIR_NAME, normalizeSettings, SCHEMA_VERSION } from "./schema.mjs";

function safeName(value) {
  return String(value ?? "").replace(/[^A-Za-z0-9_-]/g, "");
}

function requireId(value, label = "id") {
  const raw = String(value ?? "");
  const id = safeName(raw);
  if (!id || id !== raw) throw Object.assign(new Error(`非法 ${label}`), { code: "invalid-id", details: { value: raw } });
  return id;
}

export class PunctuationStore {
  constructor(workspaceDir) {
    this.workspace = path.resolve(String(workspaceDir));
    this.root = path.join(this.workspace, DIR_NAME);
    this.locks = new Map();
    this.warnings = [];
  }

  async init() {
    await fs.mkdir(this.root, { recursive: true });
    await fs.mkdir(path.join(this.root, "works"), { recursive: true });
    await fs.mkdir(path.join(this.root, "profiles"), { recursive: true });
    await fs.mkdir(path.join(this.root, "reports"), { recursive: true });
  }

  resolve(rel) {
    const target = path.resolve(this.root, rel);
    if (target !== this.root && !target.startsWith(`${this.root}${path.sep}`)) {
      throw Object.assign(new Error("路径越界"), { code: "path-escape" });
    }
    return target;
  }

  async withLock(key, fn) {
    const previous = this.locks.get(key) ?? Promise.resolve();
    let release;
    const current = new Promise((resolve) => { release = resolve; });
    const tail = previous.then(() => current);
    this.locks.set(key, tail);
    await previous;
    try {
      return await fn();
    } finally {
      release();
      if (this.locks.get(key) === tail) this.locks.delete(key);
    }
  }

  async readJson(rel, fallback = null) {
    const file = this.resolve(rel);
    try {
      const raw = await fs.readFile(file, "utf8");
      return JSON.parse(raw);
    } catch (error) {
      if (error?.code === "ENOENT") return fallback;
      if (error instanceof SyntaxError) {
        const quarantine = `${file}.corrupt-${Date.now()}`;
        await fs.rename(file, quarantine).catch(() => undefined);
        this.warnings.push(`损坏 JSON 已隔离：${rel}`);
        return fallback;
      }
      this.warnings.push(`跳过损坏的 JSON：${rel}`);
      return fallback;
    }
  }

  async writeJson(rel, value) {
    const file = this.resolve(rel);
    await fs.mkdir(path.dirname(file), { recursive: true });
    const tmp = `${file}.tmp-${process.pid}-${Math.random().toString(16).slice(2)}`;
    await fs.writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`, "utf8");
    try {
      await fs.rename(tmp, file);
    } catch (error) {
      if (error?.code === "EEXIST" || error?.code === "EPERM") {
        await fs.rm(file, { force: true });
        await fs.rename(tmp, file);
      } else {
        await fs.rm(tmp, { force: true }).catch(() => undefined);
        throw error;
      }
    }
    return value;
  }

  async writeTextAtomic(rel, content) {
    const file = this.resolve(rel);
    await fs.mkdir(path.dirname(file), { recursive: true });
    const tmp = `${file}.tmp-${process.pid}-${Math.random().toString(16).slice(2)}`;
    await fs.writeFile(tmp, String(content ?? ""), "utf8");
    try {
      await fs.rename(tmp, file);
    } catch (error) {
      if (error?.code === "EEXIST" || error?.code === "EPERM") {
        await fs.rm(file, { force: true });
        await fs.rename(tmp, file);
      } else {
        await fs.rm(tmp, { force: true }).catch(() => undefined);
        throw error;
      }
    }
  }

  async readJsonl(rel) {
    const file = this.resolve(rel);
    try {
      const raw = await fs.readFile(file, "utf8");
      return raw.split("\n").filter(Boolean).map((line) => {
        try { return JSON.parse(line); } catch { return null; }
      }).filter(Boolean);
    } catch (error) {
      if (error?.code === "ENOENT") return [];
      this.warnings.push(`跳过损坏的 JSONL：${rel}`);
      return [];
    }
  }

  async appendJsonl(rel, value) {
    const file = this.resolve(rel);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.appendFile(file, `${JSON.stringify(value)}\n`, "utf8");
  }

  async listDirs(rel) {
    const dir = this.resolve(rel);
    try {
      const entries = await fs.readdir(dir, { withFileTypes: true });
      return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
    } catch (error) {
      if (error?.code === "ENOENT") return [];
      throw error;
    }
  }

  async listFiles(rel) {
    const dir = this.resolve(rel);
    try {
      const entries = await fs.readdir(dir, { withFileTypes: true });
      return entries.filter((entry) => entry.isFile()).map((entry) => entry.name);
    } catch (error) {
      if (error?.code === "ENOENT") return [];
      throw error;
    }
  }

  // --- settings ---------------------------------------------------------
  async getSettings() {
    const raw = await this.readJson("settings.json", null);
    const settings = normalizeSettings(raw ?? {});
    if (!raw) await this.writeJson("settings.json", settings);
    return settings;
  }

  async saveSettings(patch) {
    return this.withLock("settings", async () => {
      const current = await this.getSettings();
      const next = normalizeSettings({ ...current, ...(patch ?? {}), schemaVersion: SCHEMA_VERSION });
      await this.writeJson("settings.json", next);
      return next;
    });
  }

  // --- works ------------------------------------------------------------
  async listWorks() {
    const ids = await this.listDirs("works");
    const works = [];
    for (const id of ids) {
      const meta = await this.readJson(`works/${safeName(id)}/meta.json`, null);
      if (meta) works.push(meta);
    }
    return works.sort((a, b) => String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")));
  }

  async getWork(workId) {
    if (!safeName(workId)) return null;
    return this.readJson(`works/${safeName(workId)}/meta.json`, null);
  }

  async saveWork(work) {
    const id = requireId(work.workId, "workId");
    return this.writeJson(`works/${id}/meta.json`, work);
  }

  async listSources(workId) {
    if (!safeName(workId)) return [];
    const dir = `works/${safeName(workId)}/sources`;
    const fileNames = await this.listFiles(dir);
    const sources = [];
    for (const name of fileNames.filter((item) => item.endsWith(".json"))) {
      const source = await this.readJson(`${dir}/${safeName(name.replace(/\.json$/, ""))}.json`, null);
      if (source) sources.push(source);
    }
    return sources;
  }

  async getSource(workId, sourceId) {
    if (!safeName(workId) || !safeName(sourceId)) return null;
    return this.readJson(`works/${safeName(workId)}/sources/${safeName(sourceId)}.json`, null);
  }

  async saveSource(workId, source) {
    const work = requireId(workId, "workId");
    const sourceId = requireId(source.sourceId, "sourceId");
    return this.writeJson(`works/${work}/sources/${sourceId}.json`, source);
  }

  async deleteWork(workId) {
    const id = requireId(workId, "workId");
    const file = this.resolve(`works/${id}`);
    await fs.rm(file, { recursive: true, force: true });
  }

  async deleteSource(workId, sourceId) {
    const work = requireId(workId, "workId");
    const source = requireId(sourceId, "sourceId");
    await fs.rm(this.resolve(`works/${work}/sources/${source}.json`), { force: true });
  }

  // --- profiles ---------------------------------------------------------
  async listProfiles() {
    const ids = await this.listDirs("profiles");
    const profiles = [];
    for (const id of ids) {
      const profile = await this.readJson(`profiles/${safeName(id)}/profile.json`, null);
      if (profile) profiles.push(profile);
    }
    return profiles.sort((a, b) => String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")));
  }

  async getProfile(profileId) {
    if (!safeName(profileId)) return null;
    const id = safeName(profileId);
    const profile = await this.readJson(`profiles/${id}/profile.json`, null);
    if (!profile) return null;
    const evidence = await this.readJsonl(`profiles/${id}/evidence.jsonl`);
    return { ...profile, evidence };
  }

  async _writeProfileFiles(id, profile, existing) {
    if (existing && existing.revision !== profile.revision) {
      await this.writeJson(`profiles/${id}/versions/${existing.revision}.json`, existing);
    }
    await this.writeJson(`profiles/${id}/profile.json`, profile);
    const evidence = Array.isArray(profile.evidence) ? profile.evidence : [];
    await this.writeTextAtomic(
      `profiles/${id}/evidence.jsonl`,
      evidence.map((item) => JSON.stringify(item)).join("\n") + (evidence.length ? "\n" : ""),
    );
    return profile;
  }

  async saveProfile(profile) {
    const id = requireId(profile.profileId, "profileId");
    return this.withLock(`profile:${id}`, async () => {
      const existing = await this.readJson(`profiles/${id}/profile.json`, null);
      const evidence = Array.isArray(profile.evidence)
        ? profile.evidence
        : await this.readJsonl(`profiles/${id}/evidence.jsonl`);
      return this._writeProfileFiles(id, { ...profile, evidence }, existing);
    });
  }

  async mutateProfile(profileId, mutator) {
    const id = requireId(profileId, "profileId");
    return this.withLock(`profile:${id}`, async () => {
      const existing = await this.readJson(`profiles/${id}/profile.json`, null);
      if (!existing) return null;
      const evidence = await this.readJsonl(`profiles/${id}/evidence.jsonl`);
      const draft = { ...existing, evidence };
      const next = await mutator(draft);
      if (!next) return null;
      return this._writeProfileFiles(id, { ...next, evidence: next.evidence ?? evidence }, existing);
    });
  }

  async deleteProfile(profileId) {
    const id = requireId(profileId, "profileId");
    await fs.rm(this.resolve(`profiles/${id}`), { recursive: true, force: true });
  }

  async listProfileVersions(profileId) {
    if (!safeName(profileId)) return [];
    const dir = `profiles/${safeName(profileId)}/versions`;
    try {
      const names = await fs.readdir(this.resolve(dir));
      return names.filter((name) => name.endsWith(".json")).map((name) => Number(name.replace(/\.json$/, ""))).filter(Number.isFinite).sort((a, b) => b - a);
    } catch {
      return [];
    }
  }

  async getProfileVersion(profileId, revision) {
    if (!safeName(profileId)) return null;
    return this.readJson(`profiles/${safeName(profileId)}/versions/${Number(revision)}.json`, null);
  }

  // --- reports ----------------------------------------------------------
  async saveReport(report) {
    const id = requireId(report.reportId, "reportId");
    return this.writeJson(`reports/${id}.json`, report);
  }

  async getReport(reportId) {
    if (!safeName(reportId)) return null;
    return this.readJson(`reports/${safeName(reportId)}.json`, null);
  }

  async listReports() {
    const dir = this.resolve("reports");
    try {
      const names = await fs.readdir(dir);
      const reports = [];
      for (const name of names.filter((item) => item.endsWith(".json"))) {
        const report = await this.readJson(`reports/${name}`, null);
        if (report) reports.push(report);
      }
      return reports.sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")));
    } catch {
      return [];
    }
  }

  // --- feedback ---------------------------------------------------------
  async listFeedback(limit = 100) {
    const events = await this.readJsonl("feedback.jsonl");
    return events.slice(-limit).reverse();
  }

  async appendFeedback(event) {
    return this.appendJsonl("feedback.jsonl", event);
  }
}

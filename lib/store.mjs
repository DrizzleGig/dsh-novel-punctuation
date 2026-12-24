/**
 * Local store for .dsh-novel-punctuation/. No other plugin directory is
 * ever touched. Writes are atomic; corrupt JSON is skipped, not fatal.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { DIR_NAME, normalizeSettings, SCHEMA_VERSION } from "./schema.mjs";

// Each tool invocation and panel call constructs its own store in the Host.
const pendingWrites = new Map();
const RECOVERY_WARNING = "设置文件损坏或缺失，已暂停保存证据。请到设置页核对后确认恢复。";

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
    this.lockRoot = this.root;
    this.warnings = [];
    this.settingsWarning = "";
  }

  async init() {
    await fs.mkdir(this.root, { recursive: true });
    this.lockRoot = await fs.realpath(this.root);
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
    const name = this.lockRoot + "\0" + key;
    const id = process.platform === "win32" ? name.toLowerCase() : name;
    const previous = pendingWrites.get(id) ?? Promise.resolve();
    const result = previous.then(fn);
    const tail = result.then(() => undefined, () => undefined);
    pendingWrites.set(id, tail);
    try {
      return await result;
    } finally {
      if (pendingWrites.get(id) === tail) pendingWrites.delete(id);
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
    try {
      await fs.writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`, "utf8");
      // Windows may transiently hold a reader open. Never unlink the live file.
      for (let attempt = 0; ; attempt++) {
        try {
          await fs.rename(tmp, file);
          return value;
        } catch (error) {
          if (attempt >= 4 || !["EPERM", "EBUSY", "EACCES"].includes(error.code)) throw error;
          await delay(10 * 2 ** attempt);
        }
      }
    } catch (error) {
      await fs.rm(tmp, { force: true }).catch(() => undefined);
      throw error;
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
  // Reads, recovery and evidence-bearing writes share one queue. A damaged
  // preference must never look like a brand new, opt-in workspace.
  async _readSettings() {
    const file = this.resolve("settings.json");
    let raw;
    try {
      const value = JSON.parse(await fs.readFile(file, "utf8"));
      if (value && typeof value.keepEvidence === "boolean") raw = value;
    } catch (error) {
      if (error.code === "ENOENT") {
        const damaged = (await this.listFiles(".")).some((name) => name.startsWith("settings.json.corrupt-"));
        const hasData = damaged || (await this.listDirs("works")).length || (await this.listDirs("profiles")).length
          || (await this.listFiles("reports")).length || (await this.listFiles("samples")).length;
        if (!hasData) return this.writeJson("settings.json", normalizeSettings());
      } else if (!(error instanceof SyntaxError)) {
        throw error;
      }
    }
    if (!raw) {
      await fs.rename(file, file + ".corrupt-" + Date.now()).catch((error) => {
        if (error.code !== "ENOENT") throw error;
      });
      raw = await this.writeJson("settings.json", { ...normalizeSettings(), keepEvidence: false, recoveryRequired: true });
    }
    const settings = normalizeSettings(raw);
    this.settingsWarning = raw.recoveryRequired === true ? RECOVERY_WARNING : "";
    if (raw.recoveryRequired === true) {
      settings.keepEvidence = false;
      settings.recoveryRequired = true;
      if (!this.warnings.includes(RECOVERY_WARNING)) this.warnings.push(RECOVERY_WARNING);
    } else {
      this.warnings = this.warnings.filter((warning) => warning !== RECOVERY_WARNING);
    }
    return settings;
  }

  withSettings(fn) {
    return this.withLock("settings", async () => fn(await this._readSettings()));
  }

  getSettings() {
    return this.withSettings((settings) => settings);
  }

  saveSettings({ expected, confirmRecovery, ...patch } = {}) {
    return this.withSettings(async (current) => {
      for (const key of Object.keys(patch)) {
        if (Object.hasOwn(expected ?? {}, key) &&
            JSON.stringify(expected[key]) !== JSON.stringify(current[key]) &&
            JSON.stringify(current[key]) !== JSON.stringify(patch[key])) {
          throw Object.assign(new Error("该设置已在别处修改，请刷新并还原后重新选择。"), { code: "settings-conflict" });
        }
      }
      const next = normalizeSettings({ ...current, ...patch, schemaVersion: SCHEMA_VERSION });
      if (current.recoveryRequired && confirmRecovery !== true) {
        next.keepEvidence = false;
        next.recoveryRequired = true;
      }
      await this.writeJson("settings.json", next);
      if (!next.recoveryRequired) {
        this.settingsWarning = "";
        this.warnings = this.warnings.filter((warning) => warning !== RECOVERY_WARNING);
      }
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
    // Current format stores evidence inline, so one atomic JSON write covers
    // profile + evidence. Older versions used a separate evidence.jsonl.
    if (!Array.isArray(profile.evidence)) {
      const legacy = await this.readJsonl(`profiles/${id}/evidence.jsonl`);
      profile.evidence = legacy;
    }
    return profile;
  }

  async _writeProfileFiles(id, profile) {
    return this.writeJson(`profiles/${id}/profile.json`, profile);
  }

  async _snapshotProfile(id, existing) {
    if (!existing) return;
    const { evidence, ...snapshot } = existing;
    await this.writeJson(`profiles/${id}/versions/${existing.revision}.json`, snapshot);
  }

  async saveProfile(profile) {
    const id = requireId(profile.profileId, "profileId");
    return this.withLock(`profile:${id}`, async () => {
      const existing = await this.getProfile(id);
      if (existing && existing.revision !== profile.revision) await this._snapshotProfile(id, existing);
      const evidence = Array.isArray(profile.evidence)
        ? profile.evidence
        : (existing?.evidence ?? []);
      const next = { ...profile, evidence };
      await this._writeProfileFiles(id, next);
      await fs.rm(this.resolve(`profiles/${id}/evidence.jsonl`), { force: true }).catch(() => undefined);
      return next;
    });
  }

  async mutateProfile(profileId, mutator) {
    const id = requireId(profileId, "profileId");
    return this.withLock(`profile:${id}`, async () => {
      const existing = await this.getProfile(id);
      if (!existing) return null;
      const next = await mutator(structuredClone(existing));
      // An idempotent operation returns the current revision without writing.
      if (!next) return existing;
      if (existing.revision !== next.revision) await this._snapshotProfile(id, existing);
      await this._writeProfileFiles(id, { ...next, evidence: next.evidence ?? existing.evidence ?? [] });
      await fs.rm(this.resolve(`profiles/${id}/evidence.jsonl`), { force: true }).catch(() => undefined);
      return next;
    });
  }

  async deleteProfile(profileId) {
    const id = requireId(profileId, "profileId");
    await this.withLock(`profile:${id}`, () =>
      fs.rm(this.resolve(`profiles/${id}`), { recursive: true, force: true }));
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
    return this.withLock("feedback", () => this.appendJsonl("feedback.jsonl", event));
  }
}

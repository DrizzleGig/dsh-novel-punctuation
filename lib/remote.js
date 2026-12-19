/**
 * Host half of the punctuation sidebar. Every UI call goes through the
 * same PunctuationService as the agent tools, so they never disagree.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { Remote, TypertRemoteService } from "@deepseek-ai/dsh-typert-protocol";
import { SessionId } from "@deepseek-ai/dsh-session";
import { DESCRIPTORS } from "./remote-contract.js";
import { bindRemoteMethods, runRemoteInitializers } from "./typert-bind.js";
import { PunctuationStore } from "./store.mjs";
import { PunctuationService } from "./service.mjs";
import { REMOTE_INJECT } from "./inject.mjs";
import { importSource as readSource, resolveInsideWorkspace } from "./import/index.mjs";

const fail = (message) => {
  throw new Error(message);
};

function requireText(options, key) {
  const value = options?.[key];
  if (typeof value !== "string" || !value.trim()) fail(`缺少 ${key}`);
  return value.trim();
}

class PunctuationPanelRemote extends TypertRemoteService {
  static inject = REMOTE_INJECT;

  constructor(ctx) {
    super(ctx, "punctuationPanel");
    runRemoteInitializers(this);
    ctx.typert.register({
      package: "dsh-novel-punctuation",
      face: "host",
      schemas: [],
      model: { services: [], events: [], objects: [] },
      invocations: DESCRIPTORS,
    });
  }

  agent(id) {
    const agent = this.ctx.agents.get(SessionId(id));
    if (!agent) fail("会话尚未加载或已关闭，请重新打开会话后重试。");
    return agent;
  }

  async dirFor(id) {
    const agent = this.agent(id);
    const dir = await this.ctx.workingDirectory.ensure(agent);
    if (!dir) fail("拿不到当前工作区。");
    await fs.mkdir(path.join(dir, ".dsh-novel-punctuation"), { recursive: true }).catch(() => undefined);
    return dir;
  }

  async service(id) {
    const dir = await this.dirFor(id);
    const store = new PunctuationStore(dir);
    await store.init();
    return new PunctuationService({ store, ctx: this.ctx, agent: this.agent(id), sessionId: id });
  }

  async status(id) {
    return (await this.service(id)).status();
  }

  async getState(id) {
    return (await this.service(id)).getState();
  }

  async listWorks(id) {
    return { works: await (await this.service(id)).listWorks() };
  }

  async listSources(id, options = {}) {
    const sources = await (await this.service(id)).listSources(requireText(options, "workId"));
    if (!options.summaryOnly) return { sources };
    return { sources: sources.map(({ sourceId, title, format, chars, chapterCount }) =>
      ({ sourceId, title, format, chars, chapterCount })) };
  }

  async importSource(id, options = {}) {
    const dir = await this.dirFor(id);
    const service = await this.service(id);
    return service.importSource({
      path: options.path ? resolveInsideWorkspace(dir, options.path) : undefined,
      text: options.text,
      title: options.title,
      format: options.format,
      workId: options.workId,
    });
  }

  async deleteWork(id, options = {}) {
    return (await this.service(id)).deleteWork(requireText(options, "workId"));
  }

  async deleteSource(id, options = {}) {
    const service = await this.service(id);
    return service.deleteSource(requireText(options, "workId"), requireText(options, "sourceId"));
  }

  async buildProfile(id, options = {}) {
    return (await this.service(id)).buildProfile({
      sourceIds: Array.isArray(options.sourceIds) ? options.sourceIds.map(String) : undefined,
      name: options.name,
    });
  }

  async listProfiles(id) {
    return { profiles: await (await this.service(id)).listProfiles() };
  }

  async getProfile(id, options = {}) {
    const profile = await (await this.service(id)).getProfile(options.profileId);
    return { profile };
  }

  async deleteProfile(id, options = {}) {
    return (await this.service(id)).deleteProfile(requireText(options, "profileId"));
  }

  async restoreProfile(id, options = {}) {
    return (await this.service(id)).restoreProfile(requireText(options, "profileId"), Number(options.revision));
  }

  async listProfileVersions(id, options = {}) {
    return { versions: await (await this.service(id)).listProfileVersions(requireText(options, "profileId")) };
  }

  async exportProfile(id, options = {}) {
    return (await this.service(id)).exportProfile(requireText(options, "profileId"));
  }

  async importProfile(id, options = {}) {
    return (await this.service(id)).importProfile(options.payload);
  }

  async checkBatch(id, options = {}) {
    const dir = await this.dirFor(id);
    const service = await this.service(id);
    let text = options.text;
    if (!text && options.path) {
      const imported = await readSource({ path: resolveInsideWorkspace(dir, options.path) });
      text = imported.text;
    }
    return service.checkBatch({ text, profileId: options.profileId, mode: options.mode });
  }

  async brief(id, options = {}) {
    return (await this.service(id)).brief({ profileId: options.profileId, maxChars: options.maxChars });
  }

  async check(id, options = {}) {
    const dir = await this.dirFor(id);
    const service = await this.service(id);
    let text = options.text;
    if (!text && options.path) {
      const imported = await readSource({ path: resolveInsideWorkspace(dir, options.path) });
      text = imported.text;
    }
    return service.check({
      text,
      profileId: options.profileId,
      mode: options.mode,
      kinds: options.kinds,
      limit: options.limit,
    });
  }

  async apply(id, options = {}) {
    return (await this.service(id)).apply({
      text: options.text,
      reportId: requireText(options, "reportId"),
      issueIds: Array.isArray(options.issueIds) ? options.issueIds.map(String) : undefined,
      auto: options.auto === true,
    });
  }

  async feedback(id, options = {}) {
    return (await this.service(id)).feedback({
      action: requireText(options, "action"),
      issueId: options.issueId,
      ruleId: options.ruleId,
      profileId: options.profileId,
    });
  }

  async getSettings(id) {
    return { settings: await (await this.service(id)).getSettings() };
  }

  async saveSettings(id, options = {}) {
    return { settings: await (await this.service(id)).saveSettings(options) };
  }

  async listFeedback(id, options = {}) {
    return { feedback: await (await this.service(id)).listFeedback(Number(options.limit) || 100) };
  }

  async compareProfiles(id, options = {}) {
    return (await this.service(id)).compareProfiles(requireText(options, "a"), requireText(options, "b"));
  }

  async exportReport(id, options = {}) {
    return { markdown: await (await this.service(id)).exportReport(requireText(options, "reportId")) };
  }

  async clearReportEvidence(id, options = {}) {
    return (await this.service(id)).clearReportEvidence(options);
  }
}

bindRemoteMethods(
  PunctuationPanelRemote,
  Object.fromEntries(DESCRIPTORS.map((descriptor) => [descriptor.method, "PunctuationResult"])),
  (method, name) => Remote(name),
);

export default PunctuationPanelRemote;

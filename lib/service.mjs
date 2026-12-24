/**
 * Business service shared by the Host tools and the sidebar RPC.
 * Full text is only held in memory during import/check; disk keeps
 * statistics, hashes, spans and short evidence.
 */
import {
  codePointLength,
  hashText,
  LIMITS,
  makeId,
  isStyleRule,
  normalizeOverrides,
  nowIso,
  PARSER_VERSION,
  PACKAGE_VERSION,
  STATS_VERSION,
  RULES_VERSION,
  SCHEMA_VERSION,
  qualityFor,
} from "./schema.mjs";
import { importSource as readSource, resolveInsideWorkspace } from "./import/index.mjs";
import { splitChapters, chapterLabel, median, round, truncateCodePoints } from "./core/text.mjs";
import { portableProfile } from "./analysis/transfer.mjs";
import { chapterIndex } from "./chapter-index.mjs";
import { snippetAround } from "./rules/helpers.mjs";
import { computeFeatures } from "./analysis/features.mjs";
import { listSamples, saveSample, deleteSample, compareDraft } from "./analysis/samples.mjs";
import {
  aggregateFeatures,
  collectEvidence,
  featureValue,
  profileSummary,
  topDistKey,
} from "./analysis/profile.mjs";
import { runRules, summarizeIssues } from "./rules/index.mjs";
import { applyEdits } from "./fix/apply.mjs";
import { buildBrief } from "./brief.mjs";
import { protectedRanges } from "./core/markdown.mjs";

function fail(code, message, details) {
  const error = new Error(message);
  error.code = code;
  error.details = details;
  throw error;
}

function isReportFile(name) {
  return /^rpt_[a-zA-Z0-9_-]+\.json$/.test(name);
}

function recoveryNotice(store) {
  const { settingsWarning } = store;
  return settingsWarning ? { settingsWarning } : {};
}

// A request can become more restrictive during IO, never more permissive.
function evidencePolicy(initial, current) {
  return {
    keepEvidence: initial.keepEvidence && current.keepEvidence,
    evidenceMaxCodePoints: Math.min(initial.evidenceMaxCodePoints, current.evidenceMaxCodePoints),
  };
}

function restrictEvidence(items, policy) {
  if (!policy.keepEvidence) return [];
  return items.map((item) => ({ ...item, quote: truncateCodePoints(item.quote, policy.evidenceMaxCodePoints) }));
}

function ruleSettings(settings, modeOverride) {
  return {
    region: settings.region, register: settings.register, patternPack: settings.patternPack,
    strictness: modeOverride || settings.strictness, disabledRuleIds: [...settings.disabledRuleIds].sort(),
  };
}

function trimEvidence(evidence, maxCodePoints) {
  const out = [];
  let total = 0;
  for (const item of evidence ?? []) {
    const length = codePointLength(item.quote ?? "");
    if (total + length > maxCodePoints) break;
    out.push(item);
    total += length;
  }
  return out;
}

function evidenceSize(items) {
  return (items ?? []).reduce((sum, item) => sum + codePointLength(item.quote), 0);
}

// Apply the current policy on export too. Pre-0.2.3 H18 issues copied the
// entire dialogue into two display fields independently of evidence.quote.
function reportIssue(issue, settings) {
  const safe = { ...issue, evidence: null };
  if (issue.ruleId === "H18") {
    safe.actual = '""';
    safe.suggestion = (issue.edits ?? []).map((edit) => edit.after).join("");
  }
  if (settings.keepEvidence && issue.evidence?.quote) {
    safe.evidence = { quote: truncateCodePoints(issue.evidence.quote, settings.evidenceMaxCodePoints) };
  }
  return safe;
}

function currentChunks(source) {
  const chunks = (source.chunks ?? []).filter((chunk) => chunk.eligibleCodePoints > 0);
  if (source.statsVersion === STATS_VERSION) return chunks;
  // Old source files already contain occurrence totals. Rebuild the two
  // densities in memory only. Other old segmentation cannot be reconstructed.
  for (const { features, eligibleCodePoints } of chunks) {
    for (const key of ["dash", "ellipsis"]) {
      const count = features[key + "Form"]?.count ?? 0;
      features[key + "PerK"] = { kind: "density", count, value: round(count * 1000 / eligibleCodePoints), n: 1 };
    }
  }
  return chunks;
}

// Chapter statistics describe variation within the corpus. Only the central
// recommendation is source-balanced so one long work cannot dominate it.
function combineSources(sources) {
  const groups = sources.map(currentChunks).filter((group) => group.length);
  const chapters = groups.flat();
  const combined = aggregateFeatures(chapters);
  const perSource = groups.length === 1 ? [combined] : groups.map(aggregateFeatures);
  for (const [key, stat] of Object.entries(combined.features)) {
    const samples = perSource.map((group) => group.features[key]).filter(Boolean);
    stat.sourceCount = samples.length;
    if (stat.kind === "dist") {
      const shares = {};
      let contributing = 0;
      for (const sample of samples) {
        const total = Object.values(sample.dist).reduce((sum, value) => sum + value, 0);
        if (!total) continue;
        contributing++;
        for (const [name, value] of Object.entries(sample.dist)) {
          shares[name] = (shares[name] ?? 0) + value / total;
        }
      }
      stat.dist = Object.fromEntries(Object.entries(shares)
        .sort((a, b) => b[1] - a[1])
        .map(([name, sum]) => [name, round(sum / contributing, 4)]));
    } else if (samples.length > 1) {
      const values = samples.map((sample) => sample.value);
      stat.value = stat.kind === "density"
        ? round(values.reduce((sum, value) => sum + value, 0) / values.length, 2)
        : median(values);
    }
  }
  return { ...combined, chunkCount: chapters.length };
}

export class PunctuationService {
  constructor({ store, ctx = null, agent = null, sessionId = "" }) {
    this.store = store;
    this.ctx = ctx;
    this.agent = agent;
    this.sessionId = sessionId;
  }

  async status() {
    const [settings, works, profiles, reports, feedback] = await Promise.all([
      this.store.getSettings(),
      this.store.listWorks(),
      this.store.listProfiles(),
      this.store.listFiles("reports"),
      this.store.listFeedback(20),
    ]);
    return {
      package: "dsh-novel-punctuation",
      version: PACKAGE_VERSION,
      dir: this.store.root,
      settings,
      counts: { works: works.length, profiles: profiles.length, reports: reports.filter(isReportFile).length, feedback: feedback.length },
      warnings: this.store.warnings.slice(-5),
    };
  }

  async getState() {
    const [settings, works, profiles, feedback, samples] = await Promise.all([
      this.store.getSettings(),
      this.store.listWorks(),
      this.store.listProfiles(),
      this.store.listFeedback(20),
      listSamples(this.store),
    ]);
    const active = profiles.find((profile) => profile.profileId === settings.activeProfileId) ?? profiles[0] ?? null;
    return {
      settings,
      works,
      profiles: profiles.map(profileSummary),
      activeProfile: active ? profileSummary(active) : null,
      samples,
      feedback,
      warnings: this.store.warnings.slice(-5),
    };
  }

  async listSamples() { return { samples: await listSamples(this.store) }; }
  async saveSample(options) { return saveSample(this.store, options); }
  async deleteSample(options) { return deleteSample(this.store, options); }
  async compareDraft(options) { return compareDraft(this.store, options); }

  async importSource({ path: filePath, text, title, format, workId } = {}) {
    const settings = await this.store.getSettings();
    const imported = await readSource({ path: filePath, text, title, format });
    if (codePointLength(imported.text) > settings.maxInputCodePoints) {
      fail("text-too-large", `正文超过 ${settings.maxInputCodePoints} 字上限。`);
    }
    const chapters = splitChapters(imported.text);
    const chunks = [];
    const evidence = [];
    let eligible = 0;
    for (const chapter of chapters) {
      const computed = computeFeatures(chapter.text, { protectedRanges: chapter.ranges });
      chunks.push({
        chapterIndex: chapter.index,
        title: settings.keepEvidence ? chapter.title : chapterLabel(chapter.index),
        eligibleCodePoints: computed.eligibleCodePoints,
        features: computed.features,
      });
      eligible += computed.eligibleCodePoints;
      if (settings.keepEvidence && computed.eligibleCodePoints > 0) {
        evidence.push(...collectEvidence(computed.masked, computed.features, {
          limit: 2,
          maxCodePoints: settings.evidenceMaxCodePoints,
        }).map((item) => ({ ...item, chapter: chapter.index })));
      }
    }

    const sourceId = makeId("src");
    const targetWorkId = workId || makeId("w");
    const source = {
      schemaVersion: SCHEMA_VERSION,
      statsVersion: STATS_VERSION,
      sourceId,
      workId: targetWorkId,
      title: imported.title,
      format: imported.format,
      chars: codePointLength(imported.text),
      eligibleCodePoints: eligible,
      chapterCount: chapters.length,
      hash: hashText(imported.text),
      warnings: imported.warnings ?? [],
      chunks,
      evidence: trimEvidence(evidence, LIMITS.maxCorpusEvidenceCodePoints),
      createdAt: nowIso(),
    };
    await this.store.withLock(`work:${targetWorkId}`, () => this.store.withSettings(async (currentSettings) => {
      const policy = evidencePolicy(settings, currentSettings);
      if (!policy.keepEvidence) {
        for (const chunk of chunks) chunk.title = chapterLabel(chunk.chapterIndex);
      }
      source.evidence = restrictEvidence(source.evidence, policy);
      const current = await this.store.getWork(targetWorkId);
      if (workId && current?.workId !== workId) fail("work-not-found", "指定的作品不存在。");
      const work = current ?? {
        schemaVersion: SCHEMA_VERSION,
        workId: targetWorkId,
        title: imported.title,
        region: settings.region,
        register: settings.register,
        sourceIds: [],
        charCount: 0,
        chapterCount: 0,
        evidenceCodePoints: 0,
        createdAt: nowIso(),
      };
      // Older meta.json files don't have a running total. Count them once.
      const used = work.evidenceCodePoints ?? (await this.store.listSources(targetWorkId))
        .reduce((sum, item) => sum + evidenceSize(item.evidence), 0);
      source.evidence = trimEvidence(source.evidence, LIMITS.maxWorkEvidenceCodePoints - used);
      await this.store.saveSource(targetWorkId, source);
      try {
        await this.store.saveWork({
          ...work,
          sourceIds: [...work.sourceIds, sourceId],
          charCount: work.charCount + source.chars,
          chapterCount: work.chapterCount + source.chapterCount,
          evidenceCodePoints: used + evidenceSize(source.evidence),
          updatedAt: nowIso(),
        });
      } catch (error) {
        await this.store.deleteSource(targetWorkId, sourceId);
        throw error;
      }
    }));

    return {
      ...recoveryNotice(this.store),
      workId: targetWorkId,
      sourceId,
      title: imported.title,
      chars: source.chars,
      chapters: source.chapterCount,
      warnings: source.warnings,
      quality: qualityFor(eligible, chunks.filter((chunk) => chunk.eligibleCodePoints > 0).length),
    };
  }

  async listWorks() {
    return this.store.listWorks();
  }

  async deleteWork(workId) {
    if (!workId) fail("invalid-id", "缺少 workId。");
    await this.store.withLock(`work:${workId}`, async () => {
      const work = await this.store.getWork(workId);
      if (work?.workId !== workId) fail("work-not-found", "作品不存在。");
      await this.store.deleteWork(workId);
    });
    return { ok: true, workId, warning: "关联指纹未被删除；如不再需要请手动删除。" };
  }

  async listSources(workId) {
    return this.store.withLock(`work:${workId}`, () => this.store.listSources(workId));
  }

  async deleteSource(workId, sourceId) {
    if (!workId || !sourceId) fail("invalid-id", "缺少 workId/sourceId。");
    await this.store.withLock(`work:${workId}`, async () => {
      const work = await this.store.getWork(workId);
      if (work?.workId !== workId) return;
      const source = await this.store.getSource(workId, sourceId);
      if (source?.sourceId !== sourceId) return;
      const next = {
        ...work,
        sourceIds: work.sourceIds.filter((id) => id !== sourceId),
        charCount: Math.max(0, work.charCount - source.chars),
        chapterCount: Math.max(0, work.chapterCount - source.chapterCount),
        updatedAt: nowIso(),
      };
      if (work.evidenceCodePoints != null) {
        next.evidenceCodePoints = Math.max(0, work.evidenceCodePoints - evidenceSize(source.evidence));
      }
      await this.store.saveWork(next);
      try {
        await this.store.deleteSource(workId, sourceId);
      } catch (error) {
        await this.store.saveWork(work);
        throw error;
      }
    });
    return { ok: true };
  }

  async buildProfile({ sourceIds, name } = {}) {
    const settings = await this.store.getSettings();
    const works = await this.store.listWorks();
    let sources = [];
    for (const work of works) sources.push(...(await this.listSources(work.workId)));
    if (Array.isArray(sourceIds) && sourceIds.length) {
      const wanted = new Set(sourceIds);
      sources = sources.filter((source) => wanted.has(source.sourceId));
    }
    if (!sources.length) fail("no-sources", "还没有可用的语料；先导入一本。");

    sources = sources.filter((source) => source.chunks?.some((chunk) => chunk.eligibleCodePoints > 0));
    if (!sources.length) {
      fail("empty-corpus", "语料没有可统计的正文；请重新导入。");
    }
    const combined = combineSources(sources);
    const evidence = settings.keepEvidence
      ? trimEvidence(sources.flatMap((source) => source.evidence ?? []), LIMITS.maxCorpusEvidenceCodePoints)
      : [];

    const profile = {
      schemaVersion: SCHEMA_VERSION,
      statsVersion: STATS_VERSION,
      profileId: makeId("pf"),
      name: name || sources[0].title || "未命名指纹",
      revision: 1,
      sourceRefs: sources.map((source) => ({ workId: source.workId, sourceId: source.sourceId })),
      eligibleCodePoints: combined.eligibleCodePoints,
      quality: qualityFor(combined.eligibleCodePoints, combined.chunkCount),
      chunkCount: combined.chunkCount,
      features: combined.features,
      evidence,
      overrides: { lockedRuleIds: [], mutedStyleRuleIds: [], preferredQuoteStyle: "" },
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    await this.store.withSettings(async (current) => {
      profile.evidence = restrictEvidence(profile.evidence, evidencePolicy(settings, current));
      await this.store.saveProfile(profile);
    });
    if (!settings.activeProfileId) await this.store.saveSettings({ activeProfileId: profile.profileId });
    return { profile: profileSummary(profile), quality: profile.quality, ...recoveryNotice(this.store) };
  }

  async listProfiles() {
    return (await this.store.listProfiles()).map(profileSummary);
  }

  async getProfile(profileId, settings) {
    const id = profileId || (settings ?? await this.store.getSettings()).activeProfileId;
    let profile = id ? await this.store.getProfile(id) : null;
    if (!profile && !profileId) profile = (await this.store.listProfiles())[0];
    if (!profile && profileId) fail("profile-not-found", "指纹不存在。");
    return profile ? { ...profile, statsVersion: profile.statsVersion ?? 1, overrides: normalizeOverrides(profile.overrides) } : null;
  }

  async deleteProfile(profileId) {
    if (!profileId) fail("invalid-id", "缺少 profileId。");
    const settings = await this.store.getSettings();
    await this.store.deleteProfile(profileId);
    if (settings.activeProfileId === profileId) await this.store.saveSettings({ activeProfileId: "" });
    return { ok: true };
  }

  async restoreProfile(profileId, revision) {
    const restored = await this.store.mutateProfile(profileId, async (current) => {
      const old = await this.store.getProfileVersion(profileId, revision);
      if (!old) fail("version-not-found", "找不到该指纹版本。");
      return {
        ...old,
        overrides: normalizeOverrides(old.overrides),
        revision: current.revision + 1,
        updatedAt: nowIso(),
        evidence: current.evidence ?? [],
      };
    });
    if (!restored) fail("profile-not-found", "指纹不存在。");
    return { profile: profileSummary(restored) };
  }

  async _target({ profileId, profileMode }, settings) {
    const mode = profileMode ?? (profileId ? "specified" : "default");
    if (!["default", "preset", "specified"].includes(mode) || (mode === "specified" && !profileId)) {
      fail("invalid-profile-mode", "请选择默认、仅预设或指定指纹。");
    }
    const profile = mode === "preset" ? null
      : await this.getProfile(mode === "specified" ? profileId : undefined, settings);
    return {
      profile, profileMode: mode, profileId: profile?.profileId ?? "",
      profileRevision: profile?.revision ?? 0,
    };
  }

  async brief(options = {}) {
    const settings = await this.store.getSettings();
    const { profile, profileMode } = await this._target(options, settings);
    return { ...buildBrief({ profile, settings, maxChars: options.maxChars }), profileMode };
  }

  async _prepareCheck(options) {
    const settings = await this.store.getSettings();
    const file = !options.text && options.path
      ? await readSource({ path: resolveInsideWorkspace(this.store.workspace, options.path), forCheck: true }) : null;
    const source = file ? file.text : String(options.text ?? "");
    if (!source.trim()) fail("empty-text", "待检文本为空。");
    if (codePointLength(source) > settings.maxInputCodePoints) fail("text-too-large", "待检文本超过上限。");
    const { profile, ...target } = await this._target(options, settings);
    const modeOverride = options.mode || "";
    const basis = file ? (file.format === "txt" ? "decoded" : "extracted") : "original";
    const coordinates = {
      format: file?.format ?? "paste", basis, unit: "UTF-16",
      description: {
        original: "粘贴原文，保留空白与换行",
        decoded: "解码后的 TXT 正文，不含编码标记，保留原换行",
        extracted: file?.format === "md" ? "提取后的 Markdown 正文，移除文件头和注释，统一换行"
          : "提取后的段落文本，位置不对应原文件字节",
      }[basis],
    };
    return {
      source, profile, settings, privacy: settings, target, coordinates, modeOverride,
      rules: ruleSettings(settings, modeOverride), warnings: file?.warnings ?? [],
      wanted: Array.isArray(options.kinds) && options.kinds.length ? new Set(options.kinds) : null,
      cap: Math.min(Math.max(Math.floor(Number(options.limit) || LIMITS.maxCheckIssues), 1), LIMITS.maxIssues),
    };
  }

  async _checkChunk(plan, source, ranges, offset = 0, chapterIndex) {
    const { settings, profile, target, rules, wanted, cap, modeOverride } = plan;
    const result = runRules({ text: source, settings, profile, mode: rules.strictness, ranges, deferEvidence: true });
    const filtered = wanted ? result.issues.filter((issue) => wanted.has(issue.layer)) : result.issues;
    const summary = summarizeIssues(filtered);
    const visible = filtered.slice(0, cap);
    const reportId = makeId("rpt");
    const coordinates = { ...plan.coordinates, startUtf16: offset };
    const inputLengthUtf16 = source.length;
    const inputHash = hashText(source);
    const coverage = result.coverage;
    const truncated = filtered.length > cap;
    const listed = visible.length;
    const counts = { listed, omitted: summary.total - listed, truncated, summary };
    return this.store.withSettings(async (current) => {
      plan.privacy = evidencePolicy(plan.privacy, current);
      const issues = visible.map((issue) => {
        if (plan.privacy.keepEvidence) {
          issue.evidence = { quote: snippetAround(result.context.text, issue.startUtf16, issue.endUtf16) };
        }
        return reportIssue(issue, plan.privacy);
      });
      const resultData = {
        reportId, ...target, issues, ...counts, inputLengthUtf16, coverage, coordinates, rules, modeOverride,
      };
      await this.store.saveReport({
        schemaVersion: SCHEMA_VERSION, parserVersion: PARSER_VERSION, rulesVersion: RULES_VERSION,
        ...(plan.documentHash ? { documentHash: plan.documentHash, chapterIndex } : {}),
        ...resultData, inputHash, edits: issues.flatMap((issue) => issue.edits ?? []), createdAt: nowIso(),
      });
      return { ...resultData, ...recoveryNotice(this.store), warnings: plan.warnings };
    });
  }

  async check(options = {}) {
    const plan = await this._prepareCheck(options);
    return this._checkChunk(plan, plan.source);
  }

  async checkBatch(options = {}) {
    const plan = await this._prepareCheck(options);
    const chapters = splitChapters(plan.source);
    if (chapters.length > 500) fail("too-many-chapters", "一次最多体检 500 章。");
    plan.documentHash = hashText(plan.source);
    const results = [];
    let totalIssues = 0;
    let listed = 0;
    for (const chapter of chapters) {
      const checked = await this._checkChunk(plan, chapter.text, chapter.ranges, chapter.start, chapter.index);
      results.push({
        index: chapter.index, title: chapter.title, startUtf16: chapter.start, endUtf16: chapter.end,
        reportId: checked.reportId, summary: checked.summary, listed: checked.listed,
        omitted: checked.omitted, truncated: checked.truncated,
      });
      totalIssues += checked.summary.total;
      listed += checked.listed;
    }
    if (!plan.privacy.keepEvidence) {
      for (const row of results) row.title = chapterLabel(row.index);
    }
    return {
      ...plan.target, ...recoveryNotice(this.store), coordinates: plan.coordinates, warnings: plan.warnings,
      rules: plan.rules, chapters: results, totalIssues, listed, omitted: totalIssues - listed,
      truncated: listed < totalIssues, chapterCount: results.length,
    };
  }

  async _validateReport(report, source) {
    if (!report) fail("report-not-found", "体检报告不存在或已被清理。");
    if (report.parserVersion !== PARSER_VERSION || report.rulesVersion !== RULES_VERSION) {
      fail("stale-report", "插件规则已升级；请重新体检后再应用。");
    }
    if (report.inputHash !== hashText(source)) fail("stale-report", "文本已变化，请重新体检后再应用。");
    if (report.profileId) {
      const currentProfile = await this.store.getProfile(report.profileId);
      if (!currentProfile) fail("stale-profile", "报告使用的指纹已删除；请重新体检后再应用。");
      if (currentProfile.revision !== report.profileRevision) {
        fail("stale-profile", "指纹已更新；请重新体检后再应用。");
      }
    }
    const settings = await this.store.getSettings();
    if (JSON.stringify(report.rules) !== JSON.stringify(ruleSettings(settings, report.modeOverride))) {
      fail("stale-report", "地域、文体或规则设置已变化，请重新体检。");
    }
    if (report.profileMode === "default") {
      const active = await this.getProfile(undefined, settings);
      if ((active?.profileId ?? "") !== report.profileId) fail("stale-profile", "默认指纹已变化，请重新体检。");
    }
    return settings;
  }

  async reviewChapter({ reportId, text, path, index } = {}) {
    const report = await this.store.getReport(reportId);
    if (!report?.documentHash || report.reportId !== reportId || report.chapterIndex !== index) {
      fail("stale-report", "找不到对应的章节报告，请重新整本体检。");
    }
    const { coordinates, inputLengthUtf16 } = report;
    if ((typeof text === "string") === !!path) fail("invalid-source", "请选择原来的正文或文件。");
    const file = path ? await readSource({ path: resolveInsideWorkspace(this.store.workspace, path), forCheck: true }) : null;
    const doc = file ? file.text : text;
    if (hashText(doc) !== report.documentHash || (file?.format ?? "paste") !== coordinates.format) {
      fail("stale-document", "整书内容或格式已变化，请重新整本体检。");
    }
    const start = coordinates.startUtf16;
    const chapter = doc.slice(start, start + inputLengthUtf16);
    const settings = await this._validateReport(report, chapter);
    // Return only the requested chapter, never the entire file or a persisted copy of it.
    return { text: chapter, report: {
      reportId, coordinates, inputLengthUtf16, profileId: report.profileId, profileRevision: report.profileRevision,
      summary: report.summary, listed: report.listed, omitted: report.omitted, truncated: report.truncated,
      issues: report.issues.map((issue) => reportIssue(issue, settings)), ...recoveryNotice(this.store),
    } };
  }

  async apply({ text, reportId, issueIds, auto = false, chapterPath } = {}) {
    const source = String(text ?? "");
    const report = await this.store.getReport(reportId);
    await this._validateReport(report, source);
    if (chapterPath) await this.reviewChapter({ reportId, path: chapterPath, index: report.chapterIndex });
    const selected = report.issues.filter((issue) => {
      if (!issue.edits?.length) return false;
      if (auto) return issue.layer === "hard" && issue.fixability === "auto";
      return (issueIds ?? []).includes(issue.issueId);
    });
    if (!selected.length) fail("no-edits", "没有可应用的标点建议。");
    const edits = selected.flatMap((issue) => issue.edits ?? []);
    const applied = applyEdits({ text: source, edits, protectedRanges: protectedRanges(source) });
    return {
      ...applied, reportId, appliedIssueIds: selected.map((issue) => issue.issueId),
      detected: report.summary.total, listed: report.issues.length, appliedCount: selected.length,
      omitted: report.omitted, truncated: report.truncated, notApplied: report.summary.total - selected.length,
    };
  }

  async feedback({ action, issueId, ruleId, profileId } = {}) {
    const allowed = new Set(["accept", "ignore", "lock", "unlock"]);
    if (!allowed.has(action)) fail("bad-action", "action 必须是 accept/ignore/lock/unlock。");
    if (action === "lock" || action === "unlock") {
      if (!profileId) fail("invalid-id", "锁定和解锁需要指定指纹。");
      if (!isStyleRule(ruleId)) fail("invalid-rule", "只允许锁定或解锁文体、作者和参考规则。");
    }
    const event = {
      schemaVersion: SCHEMA_VERSION,
      ts: nowIso(),
      action,
      issueId: issueId ?? "",
      ruleId: ruleId ?? "",
      profileId: profileId ?? "",
      sessionId: this.sessionId,
    };
    let overrides = null;
    let changed = false;
    let revision;
    if (action === "lock" || action === "unlock") {
      const updated = await this.store.mutateProfile(profileId, (profile) => {
        profile.overrides = normalizeOverrides(profile.overrides);
        const current = new Set(profile.overrides.lockedRuleIds ?? []);
        if (current.has(ruleId) === (action === "lock")) return null;
        changed = true;
        if (action === "lock") current.add(ruleId);
        else current.delete(ruleId);
        profile.overrides.lockedRuleIds = [...current];
        profile.revision = (profile.revision ?? 0) + 1;
        profile.updatedAt = nowIso();
        return profile;
      });
      if (!updated) fail("profile-not-found", "指纹不存在。");
      overrides = normalizeOverrides(updated.overrides);
      revision = updated.revision;
    }
    const state = { action, overrides, changed, revision };
    try {
      await this.store.appendFeedback({ ...event, revision });
    } catch (error) {
      if (!overrides) throw error;
      return { ok: true, ...state, feedbackSaved: false, partial: true,
        warning: "规则已处于所选状态，但反馈日志写入失败。可修复日志后重试，不会重复升级指纹。" };
    }
    return { ok: true, ...state, feedbackSaved: true };
  }

  async listProfileVersions(profileId) {
    return this.store.listProfileVersions(profileId);
  }

  async exportProfile(profileId) {
    const profile = await this.getProfile(profileId);
    if (!profile) fail("profile-not-found", "指纹不存在。");
    return {
      schemaVersion: SCHEMA_VERSION, exportedAt: nowIso(),
      profile: portableProfile(profile),
    };
  }

  async importProfile(payload) {
    let raw = payload;
    if (typeof raw === "string") {
      if (raw.length > 1_000_000) fail("profile-too-large", "指纹 JSON 超过 1MB。");
      try { raw = JSON.parse(raw); } catch { fail("bad-profile-json", "指纹 JSON 无法解析。"); }
    }
    if (typeof payload !== "string" && (JSON.stringify(raw)?.length ?? 0) > 1_000_000) {
      fail("profile-too-large", "指纹 JSON 超过 1MB。");
    }
    const portable = portableProfile(raw);
    const profile = {
      ...portable, profileId: makeId("pf"), name: truncateCodePoints(portable.name, 60) + "（导入）",
      revision: 1, sourceRefs: [], createdAt: nowIso(), updatedAt: nowIso(),
    };
    await this.store.saveProfile(profile);
    return { profile: profileSummary(profile) };
  }


  async getSettings() {
    return this.store.getSettings();
  }

  async saveSettings(patch) {
    return this.store.saveSettings(patch ?? {});
  }

  async listFeedback(limit = 100) {
    return this.store.listFeedback(limit);
  }

  async compareProfiles(a, b) {
    const left = await this.store.getProfile(a);
    const right = await this.store.getProfile(b);
    if (!left || !right) fail("profile-not-found", "指纹不存在。");
    const keys = new Set([...Object.keys(left.features ?? {}), ...Object.keys(right.features ?? {})]);
    const rows = [];
    const mixedStats = (left.statsVersion ?? 1) !== (right.statsVersion ?? 1);
    for (const key of keys) {
      if (mixedStats && ["dashPerK", "ellipsisPerK", "insideQuoteFinal", "quoteStyle", "dialogueCharRatio", "dialogueTurnRatio"].includes(key)) continue;
      const l = featureValue(left, key);
      const r = featureValue(right, key);
      if (!l || !r) continue;
      if (typeof l.value === "number" && typeof r.value === "number") {
        rows.push({ key, left: l.value, right: r.value, delta: Math.round((r.value - l.value) * 100) / 100 });
      } else if (l.dist && r.dist) {
        rows.push({ key, left: topDistKey(l), right: topDistKey(r) });
      }
    }
    return { left: profileSummary(left), right: profileSummary(right), rows,
      warning: mixedStats ? "统计口径不同，已跳过受影响的密度和对话指标。建议用新版重新导入并建指纹。" : "" };
  }

  previewChapterTitles() {
    return chapterIndex(this.store);
  }

  async clearChapterTitles({ confirmed, previewToken } = {}) {
    if (confirmed !== true) fail("confirmation-required", "清理章节索引前需要确认。");
    return chapterIndex(this.store, { confirmed, previewToken });
  }

  async clearReportEvidence({ confirmed } = {}) {
    if (confirmed !== true) fail("confirmation-required", "清理报告前需要确认。");
    return this.store.withLock("clear-report-evidence", async () => {
      let updated = 0;
      let skipped = 0;
      for (const file of await this.store.listFiles("reports")) {
        if (!isReportFile(file)) continue;
        const id = file.slice(0, -5);
        const report = await this.store.getReport(id);
        if (report?.reportId !== id || !Array.isArray(report.issues)) {
          skipped++;
          continue;
        }
        const issues = report.issues.map((issue) => reportIssue(issue, { keepEvidence: false }));
        if (JSON.stringify(issues) === JSON.stringify(report.issues)) continue;
        await this.store.saveReport({ ...report, issues });
        updated++;
      }
      return { updated, skipped };
    });
  }

  async exportReport(reportId) {
    const report = await this.store.getReport(reportId);
    if (!report) fail("report-not-found", "报告不存在。");
    const settings = await this.store.getSettings();
    const lines = [
      `# 标点体检报告 ${report.reportId}`,
      "",
      `- 文本 hash：${report.inputHash}`,
      `- 字数（UTF-16）：${report.inputLengthUtf16}`,
      `- 指纹：${report.profileId || "未使用"}@${report.profileRevision}`,
      `- 规则版本 ${report.rulesVersion}`,
      `- 坐标 ${report.coordinates?.description ?? "旧版提取文本"}，UTF-16 起点 ${report.coordinates?.startUtf16 ?? 0}`,
      "",
      `共 ${report.summary.total} 条，错误 ${report.summary.errors} / 警告 ${report.summary.warnings} / 提示 ${report.summary.infos}`,
      `列出 ${report.issues.length} 条` + (report.summary.total > report.issues.length
        ? `，已截断，另有 ${report.summary.total - report.issues.length} 条未列出。请分段重新体检。` : "，已全部列出。"),
      "",
    ];
    for (const raw of report.issues) {
      const issue = reportIssue(raw, settings);
      lines.push(`## ${issue.ruleId} · ${issue.severity} · ${issue.layer}`);
      lines.push("");
      lines.push(`- 原：${issue.actual || "（空）"}`);
      lines.push(`- 建议：${issue.suggestion || "保留"}`);
      lines.push(`- 说明：${issue.explanation}`);
      if (issue.evidence?.quote) lines.push(`- 证据：${issue.evidence.quote}`);
      lines.push("");
    }
    return lines.join("\n");
  }
}

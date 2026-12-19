import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { tools } from "../index.js";
import { PunctuationStore } from "../lib/store.mjs";
import { PunctuationService } from "../lib/service.mjs";
import { splitChapters, eligibleCodePoints } from "../lib/core/text.mjs";
import { LIMITS } from "../lib/schema.mjs";

async function workspace(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "punct-regression-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const store = new PunctuationStore(dir);
  await store.init();
  const service = new PunctuationService({ store });
  // The public tools construct a fresh store per call, just like panel RPC.
  const call = async (name, args) => {
    const tool = tools.find((item) => item.name === "punctuation_" + name);
    const result = await tool.execute({ dir, ...args }, { cwd: dir });
    assert.notEqual(result.ok, false, result.message);
    return result;
  };
  return { store, service, call };
}

test("reports and Markdown omit prose with evidence disabled, including legacy H18", async (t) => {
  const { store, service } = await workspace(t);
  await service.saveSettings({ keepEvidence: false });
  const dialogue = "仅用于本地测试".repeat(50);
  const text = '现在,不能留证。"' + dialogue + '"';
  const { reportId } = await service.check({ text });
  const report = await store.getReport(reportId);
  for (const data of [JSON.stringify(report), await service.exportReport(reportId)]) {
    assert.doesNotMatch(data, /不能留证|仅用于本地测试/);
  }
  assert.equal((await service.apply({ text, reportId, auto: true })).text, "现在，不能留证。“" + dialogue + "”");
  const old = report.issues.find((item) => item.ruleId === "H18");
  Object.assign(old, { actual: '"' + dialogue + '"', suggestion: "“" + dialogue + "”", evidence: { quote: dialogue.slice(0, 80) } });
  report.rulesVersion = "0.2.0";
  await store.saveReport(report);
  assert.doesNotMatch(await service.exportReport(reportId), /仅用于本地测试/);
  assert.deepEqual(await store.getReport(reportId), report);
  await assert.rejects(service.apply({ text, reportId, auto: true }), { code: "stale-report" });
  await service.saveSettings({ keepEvidence: true, evidenceMaxCodePoints: 20 });
  assert.ok(!(await service.exportReport(reportId)).includes(dialogue.slice(0, 21)));
  await assert.rejects(service.clearReportEvidence(), { code: "confirmation-required" });
  assert.deepEqual(await store.getReport(reportId), report);
  assert.deepEqual(await service.clearReportEvidence({ confirmed: true }), { updated: 1, skipped: 0 });
  const cleaned = await store.getReport(reportId);
  assert.doesNotMatch(JSON.stringify(cleaned), /仅用于本地测试/);
  assert.equal(cleaned.inputHash, report.inputHash);
  assert.deepEqual(cleaned.edits, report.edits);
  assert.equal((await service.clearReportEvidence({ confirmed: true })).updated, 0);
});

test("report evidence honors the configured code point limit", async (t) => {
  const { store, service } = await workspace(t);
  await service.saveSettings({ evidenceMaxCodePoints: 20 });
  const text = '"' + "甲😀".repeat(100) + '"';
  const { reportId } = await service.check({ text });
  const [issue] = (await store.getReport(reportId)).issues;
  assert.equal(Array.from(issue.evidence.quote).length, 20);
  assert.ok(!issue.actual.includes("甲") && !issue.suggestion.includes("甲"));
  await service.saveSettings({ keepEvidence: false });
  assert.doesNotMatch(await service.exportReport(reportId), /甲/);
});

test("evidence budget is shared by sources of a work and released on deletion", async (t) => {
  const { service, store } = await workspace(t);
  const text = Array.from({ length: 80 }, (_, i) =>
    "第" + (i + 1) + "章 春\n" + "夜".repeat(25) + "……" + "星".repeat(42) + "……" + "灯".repeat(30)).join("\n");
  const { workId, sourceId } = await service.importSource({ text });
  const used = async () => (await store.listSources(workId)).flatMap((s) => s.evidence)
    .reduce((sum, item) => sum + Array.from(item.quote).length, 0);
  const initial = await used();
  assert.ok(initial > 4000);
  const legacy = await store.getWork(workId);
  delete legacy.evidenceCodePoints;
  await store.saveWork(legacy);
  await service.importSource({ text, workId });
  assert.ok(await used() <= LIMITS.maxWorkEvidenceCodePoints);
  await service.deleteSource(workId, sourceId);
  const next = await service.importSource({ text, workId });
  assert.ok((await store.getSource(workId, next.sourceId)).evidence.length > 0);
  assert.ok(await used() <= LIMITS.maxWorkEvidenceCodePoints);
});

test("auto leaves negative signs, numeric ranges and Markdown structure intact", async (t) => {
  const { service } = await workspace(t);
  const prefix = "气温-5℃，余额-100元。温度－３度。-0.5，2010—2012。\n- 第一项\n  - 第二项\n> - 引用\n---\n- - -\n";
  const text = prefix + "他--说,好。";
  const { reportId } = await service.check({ text });
  const result = await service.apply({ text, reportId, auto: true });
  assert.equal(result.text, prefix + "他——说，好。");
});

test("parallel tool calls keep every lock, snapshot, source and count", async (t) => {
  const { store, call } = await workspace(t);
  const { workId } = await call("import", { text: "开始。" });
  const { profile: { profileId } } = await call("profile", { action: "build" });
  const rules = ["R01", "R02", "R03", "R04", "A01", "A02", "A03", "A04"];
  await Promise.all(rules.map((ruleId) => call("feedback", { profileId, action: "lock", ruleId })));
  const saved = await store.getProfile(profileId);
  assert.deepEqual(saved.overrides.lockedRuleIds.sort(), rules.slice().sort());
  assert.equal(saved.revision, 9);
  assert.equal((await store.listProfileVersions(profileId)).length, 8);
  assert.equal((await store.listFeedback()).length, 8);
  await Promise.all(rules.map((id) => call("import", { text: "模拟追加" + id, workId })));
  const work = await store.getWork(workId);
  const sources = await store.listSources(workId);
  assert.equal(sources.length, 9);
  assert.deepEqual(work.sourceIds.sort(), sources.map((item) => item.sourceId).sort());
  assert.equal(work.charCount, sources.reduce((sum, item) => sum + item.chars, 0));
  assert.equal(work.chapterCount, 9);
});

test("failed metadata commits keep the previous sources and release the queue", async (t) => {
  const { store, service } = await workspace(t);
  const { workId, sourceId } = await service.importSource({ text: "原文。" });
  const original = await store.getWork(workId);
  const save = store.saveWork;
  store.saveWork = async () => { throw new Error("write failed"); };
  await assert.rejects(service.importSource({ text: "新书", workId }), /write failed/);
  assert.deepEqual((await store.listSources(workId)).map((s) => s.sourceId), [sourceId]);
  await assert.rejects(service.deleteSource(workId, sourceId), /write failed/);
  assert.ok(await store.getSource(workId, sourceId));
  assert.deepEqual(await store.getWork(workId), original);
  store.saveWork = save;
  const remove = store.deleteSource;
  store.deleteSource = async () => { throw new Error("delete failed"); };
  await assert.rejects(service.deleteSource(workId, sourceId), /delete failed/);
  assert.deepEqual(await store.getWork(workId), original);
  store.deleteSource = remove;
  await service.importSource({ text: "重试", workId });
  assert.equal((await store.getWork(workId)).sourceIds.length, 2);
});

test("two stores deleting one source only debit the work once alongside an append", async (t) => {
  const { store, service, call } = await workspace(t);
  const { workId, sourceId } = await service.importSource({ text: "甲乙丙丁。" });
  await service.importSource({ workId, text: "另一章。" });
  const other = new PunctuationStore(store.workspace);
  await other.init();
  await Promise.all([
    service.deleteSource(workId, sourceId),
    new PunctuationService({ store: other }).deleteSource(workId, sourceId),
    call("import", { workId, text: "新章。" }),
  ]);
  const work = await store.getWork(workId);
  assert.equal(work.chapterCount, 2);
  assert.equal(work.charCount, 7);
  assert.deepEqual(work.sourceIds.sort(), (await store.listSources(workId)).map((s) => s.sourceId).sort());
});

test("check and apply retain full-width indentation and trailing newline", async (t) => {
  const { service } = await workspace(t);
  const text = "　　你好,世界。\n";
  const { reportId } = await service.check({ text });
  assert.equal((await service.apply({ text, reportId, auto: true })).text, "　　你好，世界。\n");
  await assert.rejects(service.apply({ text: text.trim(), reportId, auto: true }), { code: "stale-report" });
});

test("front matter has exactly one owner, blank prefixes stay with the first chapter", async (t) => {
  const { service, store } = await workspace(t);
  for (const prefix of ["序,言\n", "\n　\n", "", "\r\n"]) {
    const text = prefix + "第一章 春\n来。\n第二章 秋\n去。";
    const chapters = splitChapters(text);
    assert.equal(chapters.map((c) => c.text).join(""), text);
    assert.ok(chapters.every((c, i) => c.text.trim() && c.start === (chapters[i - 1]?.end ?? 0)));
    const result = await service.checkBatch({ text });
    assert.equal(result.chapterCount, prefix.trim() ? 3 : 2);
    assert.equal(result.totalIssues, prefix.trim() ? 1 : 0);
    const { workId, sourceId } = await service.importSource({ text });
    assert.equal((await store.getSource(workId, sourceId)).eligibleCodePoints, eligibleCodePoints(text));
  }
});

test("lock, unlock and restore snapshot the previous revision without evidence", async (t) => {
  const { service, store } = await workspace(t);
  await service.importSource({ text: "“你好！”" });
  const { profile: { profileId } } = await service.buildProfile();
  const evidence = (await store.getProfile(profileId)).evidence;
  assert.ok(evidence.length);
  await service.feedback({ action: "lock", profileId, ruleId: "R02" });
  await service.feedback({ action: "unlock", profileId, ruleId: "R02" });
  assert.deepEqual(await service.listProfileVersions(profileId), [2, 1]);
  const version = await store.getProfileVersion(profileId, 2);
  assert.ok(!("evidence" in version));
  assert.deepEqual(version.overrides.lockedRuleIds, ["R02"]);
  const { reportId } = await service.check({ text: "好,呀。", profileId });
  await service.restoreProfile(profileId, 2);
  const current = await store.getProfile(profileId);
  assert.equal(current.revision, 4);
  assert.deepEqual(current.overrides.lockedRuleIds, ["R02"]);
  assert.deepEqual(current.evidence, evidence);
  assert.deepEqual(await service.listProfileVersions(profileId), [3, 2, 1]);
  await assert.rejects(service.apply({ text: "好,呀。", reportId, auto: true }), { code: "stale-profile" });
});

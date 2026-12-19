import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs/promises";
import { workspace } from "./workspace.mjs";

const paragraph = "太好了！！！";
const book = (n) => Array.from({ length: n }, (_, i) => "第" + (i + 1) + "章 雨\n" + paragraph).join("\n");

test("three profile modes agree across tools, brief, batch and persisted reports", async (t) => {
  const { store, call } = await workspace(t);
  await call("import", { text: "夜深了。" });
  const build = async () => (await call("profile", { action: "build" })).profile.profileId;
  const active = await build();
  const other = await build();
  await call("feedback", { action: "lock", ruleId: "R02", profileId: active });
  for (const [opts, expected, revision, total] of [
    [{}, active, 2, 0], [{ profileMode: "default" }, active, 2, 0],
    [{ profileMode: "preset" }, "", 0, 1], [{ profileId: other }, other, 1, 1],
    [{ profileId: active, profileMode: "specified" }, active, 2, 0],
  ]) {
    const single = await call("check", { text: paragraph, ...opts });
    const batch = await call("check", { text: book(2), batch: true, ...opts });
    for (const result of [single, batch, await store.getReport(single.reportId),
      await store.getReport(batch.chapters[0].reportId), await call("brief", opts)]) {
      assert.equal(result.profileId, expected);
      assert.equal(result.profileRevision, revision);
    }
    assert.equal(single.summary.total, total);
    assert.equal(batch.totalIssues, total * 2);
  }
  assert.equal((await call("check", { text: paragraph, profileMode: "specified" })).error, "invalid-profile-mode");
});

test("batch fixes one profile and one rule set, but tighter evidence policy takes effect immediately", async (t) => {
  const { store, service, call } = await workspace(t);
  await service.importSource({ text: "样本。" });
  const { profile: { profileId } } = await service.buildProfile();
  const check = service._checkChunk.bind(service);
  let chapters = 0;
  service._checkChunk = async (...args) => {
    const result = await check(...args);
    if (++chapters === 1) {
      await call("feedback", { action: "lock", ruleId: "R02", profileId });
      await service.saveSettings({ keepEvidence: false, strictness: "conservative" });
    }
    return result;
  };
  const batch = await service.checkBatch({ text: book(5) });
  assert.equal(batch.totalIssues, 5);
  assert.equal(batch.profileRevision, 1);
  for (const [index, chapter] of batch.chapters.entries()) {
    const report = await store.getReport(chapter.reportId);
    assert.equal(report.profileRevision, 1);
    assert.equal(report.rules.strictness, "balanced");
    assert.equal(report.issues[0].ruleId, "R02");
    assert.equal(!!report.issues[0].evidence, index === 0);
    assert.ok(!chapter.title.includes("雨"));
  }
  assert.equal((await service.checkBatch({ text: book(5) })).totalIssues, 0);
  await assert.rejects(service.checkBatch({ text: book(501) }), { code: "too-many-chapters" });
  assert.equal((await store.listFiles("reports")).length, 10);
});

test("batch forwards filters and limits and returns concrete offsets", async (t) => {
  const { store, call } = await workspace(t);
  const text = book(2).replaceAll(paragraph, "甲,乙,丙！！！");
  const args = { kinds: ["hard"], limit: 1 };
  const batch = await call("check", { text, ...args, batch: true });
  assert.equal(batch.totalIssues, 4);
  assert.equal(batch.listed, 2);
  assert.equal(batch.omitted, 2);
  for (const ch of batch.chapters) {
    const report = await store.getReport(ch.reportId);
    const single = await call("check", { text: text.slice(ch.startUtf16, ch.endUtf16), ...args });
    assert.deepEqual(report.issues, single.issues);
    assert.equal(report.coordinates.startUtf16, ch.startUtf16);
    assert.deepEqual(report.issues.map((i) => i.ruleId), ["H04"]);
    assert.equal(ch.summary.total, 2);
    assert.equal(ch.truncated, true);
  }
});

test("apply rejects changed rules and implicit profile, but respects explicit modes and ignores UI-only changes", async (t) => {
  const { service } = await workspace(t);
  const text = '"早安。"';
  const report = await service.check({ text });
  const apply = (r) => service.apply({ text, reportId: r.reportId, auto: true });
  await service.saveSettings({ autoApplySafeHardRules: true, keepEvidence: false });
  assert.equal((await apply(report)).text, "“早安。”");
  await service.saveSettings({ region: "taiwan" });
  await assert.rejects(apply(report), { code: "stale-report" });
  assert.equal((await apply(await service.check({ text }))).text, "「早安。」");
  const manual = await service.check({ text: "马丁・王" });
  await service.saveSettings({ disabledRuleIds: ["R04"] });
  await assert.rejects(service.apply({ reportId: manual.reportId, text: "马丁・王",
    issueIds: manual.issues.map((i) => i.issueId) }), { code: "stale-report" });
  const implicit = await service.check({ text });
  const preset = await service.check({ text, profileMode: "preset" });
  await service.importSource({ text: "测试。" });
  await service.buildProfile();
  await assert.rejects(apply(implicit), { code: "stale-profile" });
  assert.equal((await apply(preset)).text, "「早安。」");
});

test("cutoffs stay consistent from API and Markdown to preview", async (t) => {
  const { service } = await workspace(t);
  for (const n of [49, 50, 51, 60, 200, 201]) {
    const text = "甲,乙。\n".repeat(n);
    const listed = Math.min(n, n > 100 ? 200 : 50);
    const r = await service.check({ text, limit: n > 100 ? 999 : undefined });
    assert.equal(r.listed, listed);
    assert.equal(r.omitted, n - listed);
    const applied = await service.apply({ text, reportId: r.reportId, auto: true });
    assert.equal(applied.appliedCount, listed);
    assert.equal(applied.notApplied, n - listed);
    assert.equal(applied.text.split(",").length - 1, n - listed);
    const md = await service.exportReport(r.reportId);
    assert.equal(md.match(/^## /gm).length, listed);
    assert.equal(md.includes("已截断"), listed < n);
    if (listed < n) assert.ok(md.includes((n - listed) + " 条未列出"));
  }
});

test("log write failure reports partial success and retry is revision-idempotent", async (t) => {
  const { store, service, call } = await workspace(t);
  await service.importSource({ text: "样本。" });
  const { profile: { profileId } } = await service.buildProfile();
  const event = { profileId, ruleId: "R02", action: "lock" };
  const log = store.resolve("feedback.jsonl");
  await fs.mkdir(log);
  const failed = await call("feedback", event);
  assert.equal(failed.partial, true);
  assert.equal(failed.feedbackSaved, false);
  assert.equal(failed.revision, 2);
  assert.match(failed.warning, /日志/);
  assert.equal((await call("feedback", { action: "ignore", ruleId: "R04" })).ok, false);
  await fs.rmdir(log);
  const retry = await call("feedback", event);
  assert.equal(retry.changed, false);
  assert.equal(retry.revision, 2);
  assert.equal(retry.feedbackSaved, true);
  assert.deepEqual(await service.listProfileVersions(profileId), [1]);
  assert.equal((await service.listFeedback()).length, 1);
  for (const pass of [true, false]) {
    const unlock = await call("feedback", { ...event, action: "unlock" });
    assert.equal(unlock.changed, pass);
    assert.equal(unlock.revision, 3);
  }
});

import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs/promises";
import { splitChapters } from "../lib/core/text.mjs";
import { runRules } from "../lib/rules/index.mjs";
import { applyEdits, undoEdits } from "../lib/fix/apply.mjs";
import { workspace } from "./workspace.mjs";
import { PunctuationStore } from "../lib/store.mjs";

const rules = (text) => runRules({ text, settings: {} });
function preview(text) {
  const { issues, context } = rules(text);
  const edits = issues.filter((i) => i.fixability === "auto").flatMap((i) => i.edits);
  const result = applyEdits({ text, edits, protectedRanges: context.protectedRanges });
  assert.equal(undoEdits(result), text);
  return result.text;
}

test("decimal and list lines never become chapter titles, disabled evidence keeps only ordinals", async (t) => {
  const { store, service, call } = await workspace(t);
  const prose = "细雨飘落，行人在桥边等船。".repeat(18) + "仅用于模拟的段尾甲";
  for (const text of ["1.5公里外，" + prose + "\n2.5公里处，" + prose, "1. 第一项\n2. 第二项", "1.甲，向前。\n2.乙，回首。"]) {
    assert.equal(splitChapters(text).length, 1);
  }
  const { workId, sourceId } = await service.importSource({ text: "第一章 " + prose + "\n第二章 " + prose });
  assert.ok((await store.getSource(workId, sourceId)).chunks.every((c) => !c.title.includes("段尾甲")));
  await service.saveSettings({ keepEvidence: false });
  const text = "# 第一章 模拟段尾甲\n“测试。”\n## 第二章 模拟段尾乙\n“测试。”";
  const created = await call("import", { text });
  const source = await store.getSource(created.workId, created.sourceId);
  const profile = await service.buildProfile({ sourceIds: [created.sourceId] });
  const checked = await service.check({ text });
  const batch = await call("check", { text, batch: true });
  assert.equal(batch.chapterCount, 2);
  assert.deepEqual(source.evidence, []);
  assert.deepEqual(source.chunks.map((c) => c.title), ["第 1 章", "第 2 章"]);
  for (const data of [source, batch, await store.getReport(checked.reportId), await store.getProfile(profile.profile.profileId),
    await service.exportReport(checked.reportId), await service.exportProfile(profile.profile.profileId)]) {
    assert.doesNotMatch(JSON.stringify(data), /模拟段尾|“测试。”/);
  }
});

test("chapter title cleanup is previewed, confirmed, stale-safe, idempotent and preserves statistics", async (t) => {
  const { store, service } = await workspace(t);
  const { workId, sourceId } = await service.importSource({ text: "第一章 旧题\n“夜。”\n第二章 旧题\n“晨。”" });
  const before = await store.getSource(workId, sourceId);
  before.chunks[0].title = "旧稿留存".repeat(80);
  await store.saveSource(workId, before);
  const meta = await store.getWork(workId);
  const bad = store.resolve("works/" + workId + "/sources/src_bad.json");
  await fs.writeFile(bad, "{");
  const first = await service.previewChapterTitles();
  assert.equal(first.titles, 2);
  assert.equal(first.skipped, 1);
  assert.doesNotMatch(JSON.stringify(first), /旧稿留存/);
  await assert.rejects(service.clearChapterTitles({ confirmed: false }), { code: "confirmation-required" });
  assert.deepEqual(await store.getSource(workId, sourceId), before);
  before.chunks[1].title = "变更";
  await store.saveSource(workId, before);
  await assert.rejects(service.clearChapterTitles({ ...first, confirmed: true }), { code: "stale-preview" });
  const fresh = await service.previewChapterTitles();
  assert.deepEqual(await service.clearChapterTitles({ ...fresh, confirmed: true }), { updated: 1, replaced: 2, skipped: 1 });
  for (const [i, chunk] of before.chunks.entries()) chunk.title = "第 " + (i + 1) + " 章";
  assert.deepEqual(await store.getSource(workId, sourceId), before);
  assert.deepEqual(await store.getWork(workId), meta);
  assert.equal(await fs.readFile(bad, "utf8"), "{");
  assert.equal((await service.previewChapterTitles()).titles, 0);
});

test("damaged settings fail closed across separate tools and require explicit recovery", async (t) => {
  const { dir, store, service, call } = await workspace(t);
  const text = '"唯一模拟片段,出发。"';
  await service.saveSettings({ keepEvidence: false });
  for (const malformed of ['{"keepEvidence":f', "null", "{}", '{"keepEvidence":"false"}']) {
    await fs.writeFile(store.resolve("settings.json"), malformed);
    const checks = await Promise.all([call("check", { text }), call("check", { text })]);
    for (const check of checks) {
      assert.match(check.settingsWarning, /暂停保存/);
      assert.doesNotMatch(JSON.stringify(await store.getReport(check.reportId)), /唯一模拟片段/);
    }
    const another = new PunctuationStore(dir);
    await another.init();
    const recovered = await another.saveSettings({ strictness: "strict", keepEvidence: true });
    assert.equal(recovered.keepEvidence, false);
    assert.equal(recovered.recoveryRequired, true);
    assert.ok(another.warnings.length > 0);
    const added = await call("import", { text });
    assert.deepEqual((await store.getSource(added.workId, added.sourceId)).evidence, []);
    const built = await call("profile", { action: "build" });
    assert.deepEqual((await store.getProfile(built.profile.profileId)).evidence, []);
    await another.saveSettings({ confirmRecovery: true, keepEvidence: true });
    assert.equal((await service.getSettings()).recoveryRequired, undefined);
    assert.ok((await call("check", { text })).issues[0].evidence.quote);
  }
});

test("settings merge unrelated fields and reject same-field conflicts", async (t) => {
  const { service } = await workspace(t);
  const initial = await service.getSettings();
  await service.saveSettings({ keepEvidence: false, region: "taiwan" });
  const current = await service.saveSettings({ strictness: "strict", expected: initial });
  assert.equal(current.keepEvidence, false);
  await assert.rejects(service.saveSettings({ region: "hongkong", expected: initial }), { code: "settings-conflict" });
  assert.equal((await service.getSettings()).region, "taiwan");
});

test("missing settings in a populated workspace do not restore the first-run evidence default", async (t) => {
  const { store, service } = await workspace(t);
  await service.saveSettings({ keepEvidence: false });
  await service.importSource({ text: "样本。" });
  await fs.unlink(store.resolve("settings.json"));
  const checked = await service.check({ text: "有人,来了。" });
  assert.equal(checked.issues[0].evidence, null);
  assert.ok(checked.settingsWarning);
  await service.saveSettings({ confirmRecovery: true });
  assert.equal((await service.check({ text: "有人,来了。" })).settingsWarning, undefined);
});

test("automatic edits preserve structural punctuation and units while fixing nearby prose", () => {
  for (const sample of [
    "1.她打开门\n2.她回了头", "例图![地图](map.png)", "插图![甲][图一]", "注释[^1]:这是脚注。",
    "第2章.夜话", "他打开样稿(修订).txt。", "他买了15\"的显示器和18\"的屏幕。", "数字1...5表示范围。",
    "请打开序章.txt", "笔记存放在 D:\\小说\\第一章.md。", "文件名是 a.小说", "输入 git --version 和 --help。",
    "开头<!--这是,一条说明-->尾声。", "箭头指向左边 <--，右边 -->。", "气温-.5℃，温度－5℃。",
    "东经115°30'15\"、北纬32°10'25\"", "路径 [说明](https://x.test/a.md) 结束。",
  ]) {
    const text = sample + "\n他说:你好,请坐!";
    const fixed = preview(text);
    assert.equal(fixed, sample + "\n他说：你好，请坐！");
    assert.equal(splitChapters(text).length, splitChapters(fixed).length);
  }
  assert.equal(preview("𠀀,𠀁。"), "𠀀，𠀁。");
  assert.equal(preview("他说：\"早安。\""), "他说：“早安。”");
  assert.equal(preview('"今天是 2024"'), "“今天是 2024”");
  assert.equal(preview("`<!--` 是开头。\n后文,有误。"), "`<!--` 是开头。\n后文，有误。");
  assert.deepEqual(rules("`代码`，随后。").issues, []);
});

test("fences retain document offsets across import, batch, evidence and pairing", async (t) => {
  const { store, service } = await workspace(t);
  const fence = ["```", "第一章 例子", "示范,代码。", "第二章 例子", "示范,代码。", "```"].join("\n");
  assert.equal(preview(fence.replaceAll("\n", "\r") + "\r后文,正常。"), fence.replaceAll("\n", "\r") + "\r后文，正常。");
  for (const text of ["甲\n" + fence + "\n正常,正文。",
    "# 第一章 真\r\n" + fence + "\r\n## 第二章 真\r\n正常,正文。"]) {
    const c = await service.check({ text });
    const batch = await service.checkBatch({ text });
    const positions = [];
    for (const part of batch.chapters) {
      const report = await store.getReport(part.reportId);
      positions.push(...report.issues.map((i) => part.startUtf16 + i.startUtf16));
      assert.doesNotMatch(JSON.stringify(report), /示范,代码/);
    }
    assert.deepEqual(positions, [text.lastIndexOf(",")]);
    assert.equal(c.issues[0].startUtf16, positions[0]);
    assert.equal(batch.chapterCount, text.startsWith("#") ? 2 : 1);
    const src = await service.importSource({ text });
    assert.equal((await store.getSource(src.workId, src.sourceId)).eligibleCodePoints, c.coverage.eligibleCodePoints);
  }
  const only = await service.importSource({ text: fence });
  await assert.rejects(service.buildProfile({ sourceIds: [only.sourceId] }), { code: "empty-corpus" });
  const sample = await service.importSource({ text: "他往前走。\n```\n“代码段对话标记。”……\n```" });
  assert.deepEqual((await store.getSource(sample.workId, sample.sourceId)).evidence, []);
  assert.deepEqual(rules("`(`他来了)。").issues.map((i) => i.ruleId), ["H01"]);
  assert.deepEqual(rules("链接[说明](a.md)和图片![甲](b.png)").issues, []);
  assert.equal(preview("看 https://example.com。然后他,走了。"), "看 https://example.com。然后他，走了。");
});

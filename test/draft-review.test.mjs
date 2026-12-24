import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { workspace } from "./workspace.mjs";
import { PunctuationStore } from "../lib/store.mjs";
import { PunctuationService } from "../lib/service.mjs";

const book = "第一章 归来\r\n船到了。\r\n第二章 雨巷\r\n　他,终于来了,还带着伞。\r\n";
const row = (group, key) => group.rows.find((r) => r.key === key);

test("review reuses batch report, offsets and current privacy policy without saving more reports", async (t) => {
  const { service, store } = await workspace(t);
  const { chapters } = await service.checkBatch({ text: book });
  const { reportId, index, startUtf16 } = chapters[1];
  await service.saveSettings({ keepEvidence: false });
  const { text, report } = await service.reviewChapter({ text: book, reportId, index });
  assert.equal(text, book.slice(startUtf16));
  assert.equal(report.reportId, reportId);
  assert.equal(report.coordinates.startUtf16, startUtf16);
  assert.ok(report.issues.every((i) => i.evidence === null));
  assert.equal((await store.listReports()).length, 2);
  const all = await service.apply({ text, reportId, auto: true });
  const reduced = await service.apply({ text, reportId, issueIds: all.appliedIssueIds.slice(1) });
  assert.equal(reduced.text, text.replace("来了,", "来了，"));
  assert.equal((await service.apply({ text, reportId, issueIds: all.appliedIssueIds })).text, all.text);
  assert.equal(all.text, text.replaceAll(",", "，"));
  await assert.rejects(service.reviewChapter({ text: book, reportId, index: 0 }), { code: "stale-report" });
  await assert.rejects(service.reviewChapter({ text: book.replace("船", "车"), reportId, index }), { code: "stale-document" });
  await service.saveSettings({ region: "taiwan" });
  await assert.rejects(service.reviewChapter({ text: book, reportId, index }), { code: "stale-report" });
});

test("file review only loads a requested chapter and refuses changed books and mixed sources", async (t) => {
  const { service, dir } = await workspace(t);
  const file = path.join(dir, "故事.txt");
  await fs.writeFile(file, book);
  const chapter = (await service.checkBatch({ path: file })).chapters[1];
  const args = { path: file, reportId: chapter.reportId, index: 1 };
  const { text } = await service.reviewChapter(args);
  assert.equal(text, book.slice(chapter.startUtf16));
  const apply = () => service.apply({ reportId: args.reportId, chapterPath: file, text, auto: true });
  await apply();
  assert.equal(await fs.readFile(file, "utf8"), book);
  await assert.rejects(service.reviewChapter({ ...args, text: book }), { code: "invalid-source" });
  await assert.rejects(service.reviewChapter({ ...args, path: "../not-a-book.txt" }), { code: "path-escape" });
  await fs.writeFile(file, book.replace("船", "车"));
  await assert.rejects(apply(), { code: "stale-document" });
  await assert.rejects(service.reviewChapter(args), { code: "stale-document" });
});

test("draft comparison isolates dialogue and narration, skips code/uncertain lines and reports original offsets", async (t) => {
  const { service, store, call } = await workspace(t);
  const reference = "夜色很深。她在渡口等船。她问：“你明天还会回来吗？”\n".repeat(25);
  const text = "😀\n" + "夜色很深。她在渡口等船。她问：“你——明天还会回来吗？！”\n".repeat(25)
    + "~~~\n程序——忽略！！\n~~~\n“缺引号——！";
  const report = await call("profile", { action: "compareDraft", reference, text });
  const [whole, dialogue, narration] = report.groups;
  assert.equal(row(whole, "dash").after, 25);
  assert.equal(row(dialogue, "dash").after, 25);
  assert.equal(row(dialogue, "stack").after, 25);
  assert.equal(row(narration, "dash").after, 0);
  assert.equal(row(dialogue, "dash").notable, true);
  assert.equal(report.skipped[1], 1);
  assert.equal(row(dialogue, "dash").marks.length, 5);
  for (const loc of row(dialogue, "dash").marks) assert.equal(text.slice(loc.startUtf16, loc.endUtf16), "——");
  assert.equal((await store.listReports()).length, 0);
  assert.equal((await service.getState()).samples.length, 0);
  assert.doesNotMatch(JSON.stringify(report), /她在渡口|你明天/);
});

test("manual role and thought profiles are independent, survive reopening and contain no source text", async (t) => {
  const { service, store, dir, call } = await workspace(t);
  await service.saveSettings({ keepEvidence: false });
  const a = await service.saveSample({ name: "归舟 · 小满", kind: "role", text: "树影——远了。“只有我知道……渡口之约！”" });
  const b = await service.saveSample({ name: "归舟 · 阿泽", kind: "role", text: "“回家吧。”" });
  const c = await service.saveSample({ name: "心声", kind: "thought", text: "可我明明……不想走……" });
  const d = await service.saveSample({ name: "叙事", kind: "narration", text: "灯灭了；河上安静了。“我……来了。”" });
  const e = await service.saveSample({ name: "台词", kind: "dialogue", text: "她问：“走吗？”" });
  const store2 = new PunctuationStore(dir);
  await store2.init();
  const next = new PunctuationService({ store: store2 });
  assert.equal((await next.getState()).samples.length, 5);
  assert.equal((await call("profile", { action: "samples" })).samples.length, 5);
  for (const [sample, expected] of [[a,1],[b,0],[c,2],[d,0],[e,0]]) {
    const { groups } = await next.compareDraft({ id: sample.id, text: "风里那盏灯……熄了。" });
    assert.equal(groups.length, 1);
    assert.equal(groups[0].key, sample.kind);
    assert.equal(row(groups[0], "ellipsis").before, expected);
    assert.equal(row(groups[0], "dash").before, 0);
    assert.equal(groups[0].sparse, true);
    assert.ok(groups[0].rows.every((r) => !r.notable));
    assert.doesNotMatch(await fs.readFile(store.resolve("samples/" + sample.id + ".json"), "utf8"),
      /渡口之约|我明明|河上安静|回家吧|只有我|startUtf16|quote/);
  }
  assert.equal((await store.listProfiles()).length, 0);
  assert.equal((await service.check({ text: "他,来了。" })).summary.errors, 1);
});

test("sample updates reject duplicates, crossed scopes, stale writers and unconfirmed deletes", async (t) => {
  const { service } = await workspace(t);
  const first = { kind: "role", name: "小满", text: "“慢一点！”" };
  const { id, revision } = await service.saveSample(first);
  await assert.rejects(service.compareDraft({ id, text: "走。", reference: "停。" }), /只能选择一项/);
  const append = (text, options) => service.saveSample({ id, kind: "role", revision, text, ...options });
  await assert.rejects(service.saveSample(first), /已存在/);
  await assert.rejects(append(first.text + "\n"), /已经学过/);
  await assert.rejects(append("想了想。", { kind: "thought" }), /不匹配/);
  const both = await Promise.allSettled([append("“风来了……”"), append("“雪来了！”")]);
  assert.equal(both.filter((r) => r.status === "fulfilled").length, 1);
  await assert.rejects(service.compareDraft({ id, revision, text: "雨停了。" }), /样本已更新/);
  await assert.rejects(service.deleteSample({ id, revision, confirmed: true }), /样本已更新/);
  await assert.rejects(service.deleteSample({ id, revision: 2 }), /确认/);
  assert.equal((await service.getState()).samples[0].revision, 2);
  await service.deleteSample({ id, revision: 2, confirmed: true });
  assert.equal((await service.getState()).samples.length, 0);
  await assert.rejects(service.compareDraft({ id, text: "雨停了。" }), /已删除/);
});

test("empty, protected-only, invalid and ambiguous samples cannot be learned", async (t) => {
  const { service } = await workspace(t);
  for (const [kind, text] of [["book","  "],["dialogue","“说不清。"],["narration","“我们回家。”"],["role","~~~\nabc\n~~~"],["unknown","风起了。"]]) {
    await assert.rejects(service.saveSample({ name: "坏样本", text, kind }));
  }
  await assert.rejects(service.compareDraft({ id: "../oops", text: "天亮了。" }), /有效/);
  assert.equal((await service.getState()).samples.length, 0);
});

test("review of a chapter invalidates on fingerprint revision changes without rebuilding reports", async (t) => {
  const { store, service } = await workspace(t);
  await service.importSource({ text: "她回过头来。" });
  const { profile } = await service.buildProfile();
  const batch = await service.checkBatch({ text: book });
  const args = { text: book, index: 1, reportId: batch.chapters[1].reportId };
  const first = await service.reviewChapter(args);
  await service.feedback({ action: "lock", ruleId: "R02", profileId: profile.profileId });
  await assert.rejects(service.reviewChapter(args), { code: "stale-profile" });
  await assert.rejects(service.apply({ text: first.text, reportId: args.reportId, auto: true }), { code: "stale-profile" });
  assert.equal((await store.listReports()).length, 2);
});

test("sample learning pools counts by text length, keeps scopes separate and respects workspace isolation", async (t) => {
  const { service } = await workspace(t);
  const other = await workspace(t);
  const first = await service.saveSample({ name: "同名", kind: "role", text: "走！" });
  const second = await service.saveSample({ id: first.id, revision: 1, kind: "role", text: "雨".repeat(999) });
  await service.saveSample({ name: "同名", kind: "thought", text: "也许该回家了。" });
  const result = await service.compareDraft({ id: first.id, revision: second.revision, text: "雨".repeat(300) });
  assert.equal(row(result.groups[0], "exclaim").base, 1);
  assert.equal((await service.listSamples()).samples.length, 2);
  assert.deepEqual((await other.service.listSamples()).samples, []);
  await assert.rejects(other.service.compareDraft({ id: first.id, text: "雪。" }), /已删除/);
});

test("samples alone count as existing data if workspace settings disappear", async (t) => {
  const { store, service } = await workspace(t);
  await service.saveSample({ kind: "thought", name: "独白", text: "来得及吗？" });
  await fs.unlink(store.resolve("settings.json"));
  const state = await service.getState();
  assert.equal(state.settings.recoveryRequired, true);
  assert.equal(state.settings.keepEvidence, false);
  assert.equal(state.samples.length, 1);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { zipSync, strToU8 } from "fflate";
import { PunctuationService } from "../lib/service.mjs";
import { PunctuationStore } from "../lib/store.mjs";
import { computeFeatures } from "../lib/analysis/features.mjs";
import { aggregateFeatures } from "../lib/analysis/profile.mjs";
import { runRules } from "../lib/rules/index.mjs";
import { applyEdits, undoEdits } from "../lib/fix/apply.mjs";
import { parseEpub } from "../lib/import/epub.mjs";

async function setup(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "punct-p2-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const store = new PunctuationStore(dir);
  await store.init();
  return new PunctuationService({ store });
}

test("Markdown protects only fenced code and respects matching fence lengths", () => {
  for (const fence of ["```", "~~~"]) {
    const open = fence + fence[0];
    const text = [open + "js", "甲,乙", fence, "丙,丁", open + "foo", "戊,己", open, "后记,完。"].join("\r\n");
    const { issues, context } = runRules({ text, settings: {} });
    assert.deepEqual(issues.map((i) => i.startUtf16), [text.lastIndexOf(",")]);
    assert.equal(context.protectedRanges.length, 1);
    assert.equal(runRules({ text: fence + "\n正文,测试", settings: {} }).issues.length, 0);
  }
});

test("non-editable suggestions never count as applied alone or in a mixed selection", async (t) => {
  const service = await setup(t);
  const text = "，他走了,回家了。";
  const { issues, reportId } = await service.check({ text });
  const manual = issues.find((i) => i.ruleId === "H10");
  const auto = issues.find((i) => i.ruleId === "H04");
  await assert.rejects(service.apply({ text, reportId, issueIds: [manual.issueId] }), { code: "no-edits" });
  const applied = await service.apply({ text, reportId, issueIds: [manual.issueId, auto.issueId] });
  assert.deepEqual(applied.appliedIssueIds, [auto.issueId]);
});

test("R04 interpunct works with H04, stays manual and can be undone", async (t) => {
  const service = await setup(t);
  const text = "马丁・路德,来了。";
  const { issues, reportId } = await service.check({ text });
  assert.equal((await service.apply({ text, reportId, auto: true })).text, "马丁・路德，来了。");
  const applied = await service.apply({ text, reportId, issueIds: issues.map((i) => i.issueId) });
  assert.equal(applied.text, "马丁·路德，来了。");
  assert.equal(undoEdits(applied), text);
});

test("explicit locks silence all three style layers, survive migration and never mute hard rules", async (t) => {
  const service = await setup(t);
  await service.saveSettings({ strictness: "strict", patternPack: true });
  await service.importSource({ text: "平静的一天。".repeat(4100) });
  const { profile: { profileId } } = await service.buildProfile();
  const text = "好！！！明天见。——真的？好,行。";
  const ids = async (id) => (await service.check({ text, profileId: id })).issues.map((i) => i.ruleId);
  const before = await ids(profileId);
  for (const ruleId of ["P01", "R02", "A04"]) {
    assert.ok(before.includes(ruleId), ruleId);
    await service.feedback({ profileId, action: "lock", ruleId });
  }
  await assert.rejects(service.feedback({ profileId, action: "lock", ruleId: "H04" }), { code: "invalid-rule" });
  const after = await ids(profileId);
  assert.ok(after.includes("H04"));
  assert.ok(!after.some((id) => ["R02", "A04", "P01"].includes(id)));
  const payload = await service.exportProfile(profileId);
  payload.profile.overrides.lockedRuleIds.push("H04", "P01", "A99");
  payload.profile.overrides.mutedStyleRuleIds = ["R03", "H07"];
  const imported = (await service.importProfile(payload)).profile.profileId;
  const copy = await service.getProfile(imported);
  assert.deepEqual(copy.overrides.lockedRuleIds, ["P01", "R02", "A04"]);
  assert.deepEqual(copy.overrides.mutedStyleRuleIds, ["R03"]);
  assert.deepEqual(await ids(imported), after);
  await service.feedback({ profileId: imported, action: "unlock", ruleId: "P01" });
  assert.ok((await ids(imported)).includes("P01"));
  // Earlier versions offered the lock button even for hard errors.
  const legacy = await service.store.getProfile(profileId);
  legacy.overrides.lockedRuleIds.push("H04");
  await service.store.saveProfile(legacy);
  assert.ok(!(await service.getProfile(profileId)).overrides.lockedRuleIds.includes("H04"));
  assert.ok((await ids(profileId)).includes("H04"));
  assert.ok((await service.store.getProfile(profileId)).overrides.lockedRuleIds.includes("H04"));
});

test("dialogue offsets and statistics survive mixed Windows and legacy newlines", () => {
  const lines = ["甲。", "乙。", "丙。", "丁。", "“你好；再见。”"];
  for (const sep of ["\n", "\r\n", "\r"]) {
    const text = lines.join(sep);
    const { segments, features } = computeFeatures(text);
    assert.equal(segments.dialogueSpans[0].start, text.indexOf("“"));
    assert.equal(features.semicolonDialoguePerK.count, 1);
    assert.equal(features.semicolonNarrationPerK.count, 0);
    assert.deepEqual(features.insideQuoteFinal.dist, { "。": 1 });
  }
});

test("chapter bands survive source balancing and brief counts occurrences, not shares", async (t) => {
  const service = await setup(t);
  const first = await service.importSource({ text: "第一章 春\n下雨了。\n第二章 夏\n又下雨了——\n第三章 秋\n落叶。\n第四章 冬\n下雪了——" });
  const source = await service.store.getSource(first.workId, first.sourceId);
  const expected = aggregateFeatures(source.chunks).features.dashPerK;
  const build = async () => service.getProfile((await service.buildProfile()).profile.profileId);
  const one = await build();
  for (const key of ["n", "p10", "p90", "median", "mad", "count"]) {
    assert.equal(one.features.dashPerK[key], expected[key], key);
  }
  await service.importSource({ text: "好！！！真好！！再见！！你好！！" });
  const multi = await build();
  assert.equal(multi.features.dashPerK.n, 5);
  assert.equal(multi.features.dashPerK.sourceCount, 2);
  assert.equal(expected.count, 2); // two dash runs, not four characters
  assert.equal(multi.features.dashPerK.value, Math.round(expected.value / 2 * 100) / 100);
  assert.match((await service.brief({ profileId: multi.profileId })).text, /档案里有 4 处/);
});

test("uncertain paragraphs skip style advice but keep hard errors and later paragraphs", () => {
  const text = "他喊道：“快跑！！！真相：好,走。\n好！！！";
  const result = runRules({ text, settings: { strictness: "strict", patternPack: true } });
  assert.equal(result.coverage.uncertainParagraphs, 1);
  assert.ok(result.issues.some((i) => i.ruleId === "H04"));
  const style = result.issues.filter((i) => i.layer !== "hard");
  assert.deepEqual(style.map((i) => [i.ruleId, i.startUtf16]), [["R02", text.lastIndexOf("！！！")]]);
});

test("fully protected text has zero eligible characters and cannot build a profile", async (t) => {
  const service = await setup(t);
  const text = "```js\n中文,测试\n```";
  assert.equal(computeFeatures(text).eligibleCodePoints, 0);
  assert.equal((await service.check({ text })).coverage.eligibleCodePoints, 0);
  await service.importSource({ text });
  await assert.rejects(service.buildProfile(), { code: "empty-corpus" });
  const valid = await service.importSource({ text: "这才是正文。" });
  const profile = await service.getProfile((await service.buildProfile()).profile.profileId);
  assert.deepEqual(profile.sourceRefs.map((ref) => ref.sourceId), [valid.sourceId]);
  assert.equal(profile.chunkCount, 1);
  assert.equal(profile.eligibleCodePoints, 5);
});

function epub(declaration, quote) {
  const attr = (xml) => strToU8(xml.replaceAll('"', quote));
  return zipSync({
    "META-INF/container.xml": attr('<container><rootfiles><rootfile full-path="OPS/book.opf"/></rootfiles></container>'),
    "OPS/book.opf": attr('<package><manifest><item id="a" href="a.xhtml"/><item id="b" href="b.xhtml"/></manifest><spine><itemref idref="b"/><itemref idref="a"/></spine></package>'),
    "OPS/a.xhtml": strToU8(declaration + "<html><head><title>不能混入正文</title></head><body><p>末章。</p></body></html>"),
    "OPS/b.xhtml": strToU8("<html><body><p>首章。</p></body></html>"),
  });
}

test("EPUB reads only body in spine order with either XML quote and a plain HTML doctype", () => {
  for (const quote of ["'", '"']) {
    for (const declaration of ["", "<!DOCTYPE html>", '<?xml version="1.0"?>\n<!doctype html>']) {
      assert.equal(parseEpub(epub(declaration, quote)).text, "首章。\n\n末章。");
    }
  }
  for (const declaration of ['<!DOCTYPE html SYSTEM "x">', '<!DOCTYPE html [<!ENTITY sample "text">]>', "<!DOCTYPE html><!DOCTYPE html>"]) {
    assert.throws(() => parseEpub(epub(declaration, '"')), { code: "xml-doctype" });
  }
});

function auto(text) {
  return runRules({ text, settings: {} }).issues
    .filter((issue) => issue.fixability === "auto" && issue.layer === "hard")
    .flatMap((issue) => issue.edits);
}

function checkRoundTrip(text) {
  const result = applyEdits({ text, edits: auto(text) });
  assert.equal(undoEdits(result), text);
  assert.deepEqual(auto(result.text), [], text);
  return result.text;
}

test("mixed width punctuation settles in one edit group across 1296 four-mark runs", () => {
  assert.equal(checkRoundTrip("甲,，乙,,丙；;丁:：戊.。己"), "甲，乙，丙；丁：戊。己");
  assert.equal(checkRoundTrip("版本 v1.2，气温-0.5℃。`甲,，乙`"), "版本 v1.2，气温-0.5℃。`甲,，乙`");
  const marks = ["。", ".", "…", "，", ",", "、"];
  for (const a of marks) for (const b of marks) {
    for (const c of marks) for (const d of marks) checkRoundTrip("甲" + a + b + c + d + "乙");
  }
});

test("one auto pass settles mixed ellipsis runs and all 500 seeded combinations; undo is exact", () => {
  const parts = ["甲,乙", "你好...", "走了——", "(中文)", "😃好。", "“你好！”", '"在吗"', "…", "，", "。",
    "？", "\r\n", "你好—", "`保,留`", "他说:真的?", "丙;丁", "收工。。"];
  let state = 37;
  const sample = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return parts[state % parts.length];
  };
  for (const text of ["等等...。", "好…。", "走...…", "好……。。", "走……...", "你好………。"]) {
    assert.equal(applyEdits({ text, edits: auto(text) }).text, text.replace(/[.…。]+$/, "……"));
  }
  for (let i = 0; i < 500; i++) {
    const text = Array.from({ length: 8 }, sample).join("");
    checkRoundTrip(text);
  }
});

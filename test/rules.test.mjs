import { test } from "node:test";
import assert from "node:assert/strict";
import { runRules } from "../lib/rules/index.mjs";
import { normalizeSettings } from "../lib/schema.mjs";

const settings = normalizeSettings({ region: "mainland", register: "webnovel", strictness: "balanced" });

function rules(text, extra = {}) {
  return runRules({ text, settings: { ...settings, ...extra }, profile: extra.profile ?? null });
}

test("H04 flags ASCII punctuation in Chinese context and skips protected code", () => {
  const result = rules("他走了, 你说。\n`a,b` 和 3.14 保留。");
  const h04 = result.issues.filter((issue) => issue.ruleId === "H04");
  assert.equal(h04.length, 1);
  assert.equal(h04[0].actual, ",");
  assert.equal(h04[0].edits[0].after, "，");
  assert.deepEqual(h04[0].editIds, h04[0].edits.map((edit) => edit.editId));
});

test("H06 normalizes ellipsis variants", () => {
  const result = rules("等等... 还有。。。 和 、、、");
  const h06 = result.issues.filter((issue) => issue.ruleId === "H06");
  assert.equal(h06.length, 3);
  assert.ok(h06.every((issue) => issue.edits[0].after === "……"));
});

test("H06 consumes a long ellipsis run in one edit", () => {
  const result = rules("等等………");
  const h06 = result.issues.filter((issue) => issue.ruleId === "H06");
  assert.equal(h06.length, 1);
  assert.equal(h06[0].actual, "………");
  assert.equal(h06[0].edits[0].after, "……");
});

test("H07 consumes a long dash run in one edit", () => {
  const result = rules("他————说");
  const h07 = result.issues.filter((issue) => issue.ruleId === "H07");
  assert.equal(h07.length, 1);
  assert.equal(h07[0].actual, "————");
  assert.equal(h07[0].edits[0].after, "——");
});

test("H07 normalizes dash variants but leaves ranges alone", () => {
  const result = rules("他--说 和 2010—2012 年");
  const h07 = result.issues.filter((issue) => issue.ruleId === "H07");
  assert.equal(h07.length, 1);
  assert.equal(h07[0].actual, "--");
});

test("H08 dedupes sentence marks", () => {
  const result = rules("好。。 然后，， 再说；；");
  const h08 = result.issues.filter((issue) => issue.ruleId === "H08");
  assert.equal(h08.length, 3);
});

test("H10 reports line-start punctuation without auto fix", () => {
  const result = rules("第一行\n，第二行");
  const h10 = result.issues.filter((issue) => issue.ruleId === "H10");
  assert.equal(h10.length, 1);
  assert.equal(h10[0].fixability, "manual");
});

test("H12 reports a space after a full-width mark without touching the invariant", () => {
  const result = rules("他走了， 你说。");
  const h12 = result.issues.filter((issue) => issue.ruleId === "H12");
  assert.equal(h12.length, 1);
  assert.equal(h12[0].fixability, "manual");
  assert.equal(h12[0].edits.length, 0);
});

test("H05 converts nested half-width parentheses around Chinese", () => {
  const result = rules("((中文))");
  const h05 = result.issues.filter((issue) => issue.ruleId === "H05");
  assert.equal(h05.length, 2);
  const edits = h05.flatMap((issue) => issue.edits);
  assert.equal(edits.length, 4);
});

test("H18 converts ASCII quotes around Chinese", () => {
  const result = rules('他说："走吧。"');
  const h18 = result.issues.filter((issue) => issue.ruleId === "H18");
  assert.equal(h18.length, 1);
  assert.equal(h18[0].edits.length, 2);
  assert.equal(h18[0].edits[0].after, "“");
  assert.equal(h18[0].edits[1].after, "”");
});

test("R01 reports a non-region quote system when no profile matches", () => {
  const result = rules("「你来了。」她说。\n「嗯。」他说。\n「走吧。」她说。");
  const r01 = result.issues.filter((issue) => issue.ruleId === "R01");
  assert.equal(r01.length, 1);
  assert.equal(r01[0].actual, "corner");
});

test("R01 is not suppressed by an insufficient profile", () => {
  const profile = {
    quality: "insufficient",
    name: "低质量",
    overrides: { lockedRuleIds: [], mutedStyleRuleIds: [] },
    features: { quoteStyle: { dist: { curly: 1 }, count: 1 } },
  };
  const result = rules("「你来了。」她说。\n「嗯。」他说。\n「走吧。」她说。", { profile });
  assert.equal(result.issues.filter((issue) => issue.ruleId === "R01").length, 1);
});

test("custom rule toggles disable style rules but never hard errors", () => {
  const text = "「你来了。」她说。\n「嗯。」他说。\n「走吧。」她说。他走了,";
  const disabled = rules(text, { disabledRuleIds: ["R01", "H04"] });
  assert.equal(disabled.issues.filter((issue) => issue.ruleId === "R01").length, 0);
  assert.equal(disabled.issues.filter((issue) => issue.ruleId === "H04").length, 1);
});

test("R02 flags stacking beyond webnovel tolerance", () => {
  const result = rules("不！！！ 别！！！");
  const r02 = result.issues.filter((issue) => issue.ruleId === "R02");
  assert.ok(r02.length >= 1);
});

test("A01 reports quote style mismatch against a usable profile", () => {
  const profile = {
    quality: "usable",
    name: "目标",
    overrides: { lockedRuleIds: [], mutedStyleRuleIds: [] },
    features: {
      quoteStyle: { dist: { curly: 10 }, count: 10 },
      dashPerK: { value: 0.5, median: 0.5, p90: 1.0 },
      semicolonDialoguePerK: { value: 0 },
      stacking: { dist: {}, count: 0 },
      tagPosition: { dist: { after: 10 }, count: 10 },
    },
  };
  const result = rules("「你来了。」她说。\n「嗯。」他说。\n「走吧。」她说。", { profile });
  const a01 = result.issues.filter((issue) => issue.ruleId === "A01");
  assert.equal(a01.length, 1);
  assert.equal(a01[0].layer, "author");
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { runRules } from "../lib/rules/index.mjs";
import { applyEdits, invariant, undoEdits } from "../lib/fix/apply.mjs";
import { normalizeSettings } from "../lib/schema.mjs";
import { protectedRanges } from "../lib/core/markdown.mjs";

const settings = normalizeSettings({ region: "mainland", register: "webnovel", strictness: "balanced" });

test("apply only punctuation and keep the strip invariant", () => {
  const text = "他走了, 你说。等等...";
  const result = runRules({ text, settings, profile: null });
  const edits = result.issues.flatMap((issue) => issue.edits ?? []);
  const applied = applyEdits({ text, edits, protectedRanges: protectedRanges(text) });
  assert.equal(applied.text, "他走了， 你说。等等……");
  assert.equal(invariant(text, applied.text).ok, true);
});

test("undo restores the exact original", () => {
  const text = "他走了, 你说。等等...";
  const result = runRules({ text, settings, profile: null });
  const edits = result.issues.flatMap((issue) => issue.edits ?? []);
  const applied = applyEdits({ text, edits });
  const undone = undoEdits({ text: applied.text, applied: applied.applied });
  assert.equal(undone, text);
});

test("edits inside protected ranges are rejected", () => {
  const text = "`a,b` 和 3.14";
  const result = runRules({ text, settings, profile: null });
  const edits = result.issues.flatMap((issue) => issue.edits ?? []);
  assert.equal(edits.length, 0);
});

test("overlapping edits are rejected", () => {
  const text = "abc";
  const edits = [
    { editId: "a", startUtf16: 0, endUtf16: 2, expectedBefore: "ab", after: "x" },
    { editId: "b", startUtf16: 1, endUtf16: 3, expectedBefore: "bc", after: "y" },
  ];
  assert.throws(() => applyEdits({ text, edits }), /重叠/);
});

test("stale expectedBefore is rejected", () => {
  const text = "他走了，";
  const edits = [{ editId: "x", startUtf16: 0, endUtf16: 1, expectedBefore: "你", after: "我" }];
  assert.throws(() => applyEdits({ text, edits }), /expectedBefore/);
});

test("pair edits are applied atomically and stay reversible", () => {
  const text = '他说："走吧。"';
  const result = runRules({ text, settings, profile: null });
  const issue = result.issues.find((item) => item.ruleId === "H18");
  assert.ok(issue);
  const applied = applyEdits({ text, edits: issue.edits });
  assert.equal(applied.text, "他说：“走吧。”");
  const undone = undoEdits({ text: applied.text, applied: applied.applied });
  assert.equal(undone, text);
});

test("overlapping hard rules are filtered before apply", () => {
  const text = "他说……。。";
  const result = runRules({ text, settings, profile: null });
  const edits = result.issues.flatMap((issue) => issue.edits ?? []);
  const applied = applyEdits({ text, edits });
  assert.equal(applied.invariant.ok, true);
});

test("nested half-width parentheses are all converted", () => {
  const text = "((中文))";
  const result = runRules({ text, settings, profile: null });
  const edits = result.issues.flatMap((issue) => issue.edits ?? []);
  const applied = applyEdits({ text, edits });
  assert.equal(applied.text, "（（中文））");
});

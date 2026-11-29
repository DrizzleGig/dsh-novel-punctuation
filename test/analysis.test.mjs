import { test } from "node:test";
import assert from "node:assert/strict";
import { analyzeSegments } from "../lib/analysis/segments.mjs";
import { computeFeatures } from "../lib/analysis/features.mjs";
import { aggregateFeatures, buildProfileData, profileSummary } from "../lib/analysis/profile.mjs";

const SAMPLE = `第一章 测试
他走进屋子，看见她坐在窗边。
“你来了。”她说。
“嗯。”他把伞靠在门边，雨水顺着伞骨往下滴。
她没回头，只说：“把门关上。”
他愣了一下，还是把门带上了。
`;

test("segments finds dialogue spans, tags and styles", () => {
  const segments = analyzeSegments(SAMPLE);
  assert.ok(segments.paragraphs.length >= 5);
  assert.ok(segments.dialogueSpans.length >= 2);
  assert.ok(segments.tags.length >= 2);
  assert.equal(segments.quoteStyle.curly, 3);
  assert.ok(segments.dialogueChars > 0);
  assert.ok(segments.narrationChars > 0);
  assert.equal(segments.uncertain, false);
});

test("segments marks unclosed quotes as uncertain", () => {
  const segments = analyzeSegments("他低声说：“别走\n她站在原地。\n");
  assert.equal(segments.uncertain, true);
  assert.equal(segments.paragraphs[0].confidence, "low");
});

test("segments does not mistake 说道路 for a dialogue tag", () => {
  const segments = analyzeSegments("他说道路很远，前面没有灯。\n");
  assert.equal(segments.tags.length, 0);
});

test("segments marks an unclosed ASCII quote as uncertain", () => {
  const segments = analyzeSegments('他说"别走。\n');
  assert.equal(segments.uncertain, true);
});

test("features computes densities, distributions and tag stats", () => {
  const result = computeFeatures(SAMPLE);
  assert.ok(result.eligibleCodePoints > 20);
  assert.ok(result.features.commaPerK.value > 0);
  assert.ok(result.features.quoteStyle.dist.curly >= 2);
  assert.ok(result.features.ellipsisForm);
  assert.ok(result.features.dashForm);
  assert.ok(result.features.tagPosition.dist);
  assert.ok(result.features.insideQuoteFinal.dist["。"] >= 1);
  assert.ok(result.features.markBigrams.dist);
});

test("aggregateFeatures produces median/MAD/percentiles and quality", () => {
  const chunks = [computeFeatures(SAMPLE), computeFeatures(SAMPLE)];
  const aggregate = aggregateFeatures(chunks);
  assert.ok(aggregate.eligibleCodePoints > 40);
  const dash = aggregate.features.dashPerK;
  assert.equal(dash.kind, "density");
  assert.equal(dash.n, 2);
  assert.equal(typeof dash.median, "number");
  assert.equal(typeof dash.mad, "number");
  assert.equal(typeof dash.p90, "number");
});

test("buildProfileData and summary stay deterministic", () => {
  const chunks = [computeFeatures(SAMPLE)];
  const profile = buildProfileData({ name: "测试", sourceRefs: [{ workId: "w", sourceId: "s" }], chunks });
  assert.equal(profile.schemaVersion, 1);
  assert.ok(["insufficient", "provisional", "usable", "strong"].includes(profile.quality));
  const summary = profileSummary({ ...profile, profileId: "pf_test" });
  assert.equal(summary.profileId, "pf_test");
  assert.equal(summary.quoteStyle, "弯引号“”");
});

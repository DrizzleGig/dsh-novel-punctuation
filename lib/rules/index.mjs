/**
 * Rule orchestration: build one context, run layers in priority order,
 * drop style advice that overlaps a hard error, dedupe and sort.
 */
import { findPairs, scanMarks } from "../core/tokenize.mjs";
import { protectedRanges, isProtected, mergeRanges } from "../core/markdown.mjs";
import { splitSentences } from "../core/text.mjs";
import { computeFeatures, maskProtected } from "../analysis/features.mjs";
import { getPresets } from "./presets.mjs";
import { hardRules } from "./hard.mjs";
import { registerRules } from "./register.mjs";
import { authorRules } from "./author.mjs";
import { patternRules } from "./pattern.mjs";
import { compareIssues, severityRank, PARSER_VERSION, RULES_VERSION } from "../schema.mjs";

export function buildRuleContext({ text, settings, profile, ranges, deferEvidence = false }) {
  const source = String(text ?? "");
  ranges ??= protectedRanges(source);
  const computed = computeFeatures(source, { protectedRanges: ranges });
  const visible = computed.masked;
  const marks = scanMarks(visible);
  const { pairs, unmatched } = findPairs(visible, { marks });
  const presets = getPresets(settings);
  return {
    text: visible,
    deferEvidence,
    settings,
    profile: profile ?? null,
    protectedRanges: ranges,
    marks,
    pairs,
    unmatched,
    segments: computed.segments,
    features: computed.features,
    eligibleCodePoints: computed.eligibleCodePoints,
    sentences: splitSentences(visible),
    region: presets.region,
    register: presets.register,
  };
}

export function runRules({ text, settings, profile, mode, ranges, deferEvidence }) {
  const context = buildRuleContext({ text, settings, profile, ranges, deferEvidence });
  const strictness = mode ?? settings.strictness ?? "balanced";
  const issues = [];

  for (const issue of hardRules(context)) issues.push(issue);
  if (strictness !== "conservative") {
    // Mask uncertain paragraphs before applying per-rule limits or picking
    // the first example. Offsets remain relative to the unmodified input.
    const uncertain = context.segments.paragraphs.filter((p) => p.confidence === "low");
    let style = context;
    if (uncertain.length) {
      const masked = maskProtected(context.text, uncertain);
      const computed = computeFeatures(masked, { protectedRanges: context.protectedRanges });
      style = {
        ...context, text: masked, features: computed.features, segments: computed.segments,
        marks: scanMarks(masked), sentences: splitSentences(masked),
      };
    }
    for (const issue of registerRules(style)) issues.push(issue);
    issues.push(...authorRules(style));
    if (settings.patternPack && strictness === "strict") issues.push(...patternRules(style));
  }

  const hardSpans = issues.some((item) => item.layer !== "hard")
    ? mergeRanges(issues.filter((issue) => issue.layer === "hard")
      .map((issue) => ({ start: issue.startUtf16, end: issue.endUtf16 })))
    : [];
  const filtered = issues.filter((issue) => {
    if (issue.layer === "hard") return true;
    return !isProtected(hardSpans, issue.startUtf16, issue.endUtf16);
  });

  const seen = new Set();
  const deduped = [];
  for (const issue of filtered.sort(compareIssues)) {
    const key = `${issue.ruleId}:${issue.startUtf16}:${issue.endUtf16}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(issue);
  }

  // Two hard rules can describe the same characters (e.g. duplicate periods
  // and ellipsis+period). Keep the first (higher severity/rule order) and
  // drop any later issue whose edit would overlap an already accepted edit.
  const disabled = new Set([
    ...(settings.disabledRuleIds ?? []),
    ...(profile?.overrides?.lockedRuleIds ?? []),
    ...(profile?.overrides?.mutedStyleRuleIds ?? []),
  ]);
  // Check all edits in a group before marking the occupied UTF-16 positions.
  // This preserves priority without scanning every previously accepted span.
  const used = new Uint8Array(context.text.length);
  const finalIssues = [];
  for (const issue of deduped) {
    if (issue.layer !== "hard" && disabled.has(issue.ruleId)) continue;
    const edits = issue.edits ?? [];
    const conflicts = edits.some((edit) => used.subarray(edit.startUtf16, edit.endUtf16).includes(1));
    if (conflicts) continue;
    finalIssues.push(issue);
    for (const edit of edits) used.fill(1, edit.startUtf16, edit.endUtf16);
  }

  const summary = summarizeIssues(finalIssues);

  return {
    issues: finalIssues,
    summary,
    context,
    coverage: {
      eligibleCodePoints: context.eligibleCodePoints,
      protectedRanges: context.protectedRanges.length,
      uncertainParagraphs: context.segments.paragraphs.filter((paragraph) => paragraph.confidence === "low").length,
      profileQuality: profile?.quality ?? "none",
    },
    versions: { parser: PARSER_VERSION, rules: RULES_VERSION },
  };
}

export function summarizeIssues(issues) {
  const list = issues ?? [];
  return {
    total: list.length,
    hard: list.filter((issue) => issue.layer === "hard").length,
    register: list.filter((issue) => issue.layer === "register").length,
    author: list.filter((issue) => issue.layer === "author").length,
    pattern: list.filter((issue) => issue.layer === "pattern").length,
    errors: list.filter((issue) => issue.severity === "error").length,
    warnings: list.filter((issue) => issue.severity === "warning").length,
    infos: list.filter((issue) => issue.severity === "info").length,
  };
}

export function compareSeverity(a, b) {
  return severityRank(a) - severityRank(b);
}

/**
 * Rule orchestration: build one context, run layers in priority order,
 * drop style advice that overlaps a hard error, dedupe and sort.
 */
import { findPairs, scanMarks } from "../core/tokenize.mjs";
import { protectedRanges } from "../core/markdown.mjs";
import { splitSentences } from "../core/text.mjs";
import { computeFeatures, maskProtected } from "../analysis/features.mjs";
import { getPresets } from "./presets.mjs";
import { hardRules } from "./hard.mjs";
import { registerRules } from "./register.mjs";
import { authorRules } from "./author.mjs";
import { patternRules } from "./pattern.mjs";
import { compareIssues, severityRank, PARSER_VERSION, RULES_VERSION } from "../schema.mjs";

export function buildRuleContext({ text, settings, profile }) {
  const source = String(text ?? "");
  const ranges = protectedRanges(source);
  const computed = computeFeatures(source, { protectedRanges: ranges });
  const { pairs, unmatched } = findPairs(source);
  const presets = getPresets(settings);
  return {
    text: source,
    settings,
    profile: profile ?? null,
    protectedRanges: ranges,
    marks: scanMarks(source),
    pairs,
    unmatched,
    segments: computed.segments,
    features: computed.features,
    eligibleCodePoints: computed.eligibleCodePoints,
    sentences: splitSentences(source),
    region: presets.region,
    register: presets.register,
  };
}

export function runRules({ text, settings, profile, mode }) {
  const context = buildRuleContext({ text, settings, profile });
  const strictness = mode ?? settings.strictness ?? "balanced";
  const issues = [];

  issues.push(...hardRules(context));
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
    issues.push(...registerRules(style));
    issues.push(...authorRules(style));
    if (settings.patternPack && strictness === "strict") issues.push(...patternRules(style));
  }

  const hardSpans = issues.filter((issue) => issue.layer === "hard");
  const filtered = issues.filter((issue) => {
    if (issue.layer === "hard") return true;
    return !hardSpans.some((hard) => issue.startUtf16 < hard.endUtf16 && issue.endUtf16 > hard.startUtf16);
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
  const spans = [];
  const finalIssues = [];
  for (const issue of deduped) {
    if (issue.layer !== "hard" && disabled.has(issue.ruleId)) continue;
    const edits = issue.edits ?? [];
    const conflicts = edits.some((edit) => spans.some((span) => edit.startUtf16 < span.end && edit.endUtf16 > span.start));
    if (conflicts) continue;
    finalIssues.push(issue);
    for (const edit of edits) spans.push({ start: edit.startUtf16, end: edit.endUtf16 });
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

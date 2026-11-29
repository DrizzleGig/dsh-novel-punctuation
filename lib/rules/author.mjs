/**
 * Author-deviation rules. Only localizable features produce per-instance
 * advice; distribution-only features stay in the report. Requires a usable
 * profile; insufficient/provisional profiles never emit these.
 */
import { isInsideDialogue } from "../analysis/segments.mjs";
import { makeIssue, snippetAround, inProtected } from "./helpers.mjs";
import { featureValue, topDistKey } from "../analysis/profile.mjs";

function usable(profile) {
  return profile && (profile.quality === "usable" || profile.quality === "strong");
}

function locked(context, ruleId) {
  return (context.profile?.overrides?.lockedRuleIds ?? []).includes(ruleId) ||
    (context.profile?.overrides?.mutedStyleRuleIds ?? []).includes(ruleId);
}

export function authorRules(context) {
  const issues = [];
  const { text, segments, profile, features, protectedRanges } = context;
  if (!usable(profile)) return issues;

  // A01: quote style differs from the target profile.
  const quoteBase = featureValue(profile, "quoteStyle");
  const quoteNow = features.quoteStyle;
  const preferred = topDistKey(quoteBase);
  const actual = topDistKey(quoteNow);
  if (preferred && actual && preferred !== actual && (quoteNow?.count ?? 0) >= 3 && !locked(context, "A01")) {
    const first = segments.dialogueSpans.find((span) => span.style === actual);
    if (first && !inProtected(protectedRanges, first.start, first.end)) {
      issues.push(makeIssue(context, {
        ruleId: "A01",
        layer: "author",
        severity: "warning",
        confidence: "high",
        start: first.start,
        end: first.end,
        actual,
        suggestion: preferred,
        explanation: `目标指纹 ${quoteBase.count} 处对话里主要用 ${preferred}；这篇主要用 ${actual}。`,
        sourceRef: `指纹 ${profile.name}`,
        fixability: "manual",
        evidence: { quote: snippetAround(text, first.start, first.end) },
      }));
    }
  }

  // A02: dash density well above the profile's own high band.
  const dashBase = featureValue(profile, "dashPerK");
  const dashNow = features.dashPerK;
  if (dashBase && dashNow && !locked(context, "A02")) {
    const threshold = Math.max((dashBase.p90 ?? dashBase.value ?? 0) * 1.4, (dashBase.value ?? 0) + 0.5);
    if (dashNow.value > threshold) {
      const mark = context.marks.find((item) => item.char === "—");
      if (mark && !inProtected(protectedRanges, mark.start, mark.end)) {
        issues.push(makeIssue(context, {
          ruleId: "A02",
          layer: "author",
          severity: "info",
          confidence: "medium",
          start: mark.start,
          end: mark.end,
          actual: `每千字 ${dashNow.value}`,
          suggestion: `目标约 ${dashBase.value}，p90 ${dashBase.p90 ?? "-"}`,
          explanation: "破折号密度明显高于目标指纹；逐处看是否只是装饰性停顿，不必一刀切删。",
          sourceRef: `指纹 ${profile.name}`,
          fixability: "manual",
          evidence: { quote: snippetAround(text, mark.start, mark.end) },
        }));
      }
    }
  }

  // A03: semicolons inside dialogue where the profile almost never uses them.
  const semiBase = featureValue(profile, "semicolonDialoguePerK");
  if (semiBase && (semiBase.value ?? 0) < 0.2 && !locked(context, "A03")) {
    let count = 0;
    for (const mark of context.marks) {
      if (mark.char !== "；") continue;
      if (!isInsideDialogue(segments, mark.start, mark.end)) continue;
      if (inProtected(protectedRanges, mark.start, mark.end)) continue;
      issues.push(makeIssue(context, {
        ruleId: "A03",
        layer: "author",
        severity: "info",
        confidence: "medium",
        start: mark.start,
        end: mark.end,
        actual: "；",
        suggestion: "。或，",
        explanation: "目标指纹的对话里几乎不用分号；对话里的分号容易显得书面腔。",
        sourceRef: `指纹 ${profile.name}`,
        fixability: "manual",
        edits: [],
        evidence: { quote: snippetAround(text, mark.start, mark.end) },
      }));
      count += 1;
      if (count >= 5) break;
    }
  }

  // A04: stacking used where the profile has none.
  const stackingBase = featureValue(profile, "stacking");
  const baseStackingTotal = Object.values(stackingBase?.dist ?? {}).reduce((sum, value) => sum + value, 0);
  if (stackingBase && baseStackingTotal === 0 && !locked(context, "A04")) {
    const match = /[！!？?]{2,}/.exec(text);
    if (match && !inProtected(protectedRanges, match.index, match.index + match[0].length)) {
      issues.push(makeIssue(context, {
        ruleId: "A04",
        layer: "author",
        severity: "info",
        confidence: "medium",
        start: match.index,
        end: match.index + match[0].length,
        actual: match[0],
        suggestion: match[0].slice(0, 1),
        explanation: "目标指纹里没有叠用感叹/问号；建议保留一个。",
        sourceRef: `指纹 ${profile.name}`,
        fixability: "manual",
        evidence: { quote: snippetAround(text, match.index, match.index + match[0].length) },
      }));
    }
  }

  // A05: dialogue tag position distribution is report-only, but a single
  // info issue points at the first tag so the author can see the difference.
  const tagBase = featureValue(profile, "tagPosition");
  const tagNow = features.tagPosition;
  const preferredTag = topDistKey(tagBase);
  const actualTag = topDistKey(tagNow);
  if (preferredTag && actualTag && preferredTag !== actualTag && (tagNow?.count ?? 0) >= 3 && !locked(context, "A05")) {
    const first = segments.tags[0];
    if (first) {
      issues.push(makeIssue(context, {
        ruleId: "A05",
        layer: "author",
        severity: "info",
        confidence: "low",
        start: first.start,
        end: first.end,
        actual: actualTag,
        suggestion: preferredTag,
        explanation: `目标指纹的提示语以 ${preferredTag} 为主；这篇以 ${actualTag} 为主。只报告分布，不逐句改。`,
        sourceRef: `指纹 ${profile.name}`,
        fixability: "none",
        evidence: { quote: snippetAround(text, first.start, first.end) },
      }));
    }
  }

  return issues;
}

/**
 * Register/region conventions. These express "what readers of this genre
 * and region expect", not absolute correctness. Every rule is suppressible
 * by an explicit author lock and never suppresses hard errors.
 */
import { makeEdit, makeIssue, snippetAround, inProtected } from "./helpers.mjs";

function locked(context, ruleId) {
  return (context.profile?.overrides?.lockedRuleIds ?? []).includes(ruleId) ||
    (context.profile?.overrides?.mutedStyleRuleIds ?? []).includes(ruleId);
}

export function registerRules(context) {
  const issues = [];
  const { text, segments, region, register, settings, profile, protectedRanges } = context;

  // R01: quote system differs from the region preset. If a usable profile
  // already matches the current text, the author's fingerprint wins.
  const depthZero = segments.dialogueSpans.filter((span) => span.depth === 0);
  const styleCounts = {};
  for (const span of depthZero) styleCounts[span.style] = (styleCounts[span.style] ?? 0) + 1;
  const topStyle = Object.entries(styleCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  const expectedStyle = region.id === "mainland" ? "curly" : "corner";
  const usableProfile = profile && (profile.quality === "usable" || profile.quality === "strong");
  const profileTop = usableProfile && profile?.features?.quoteStyle?.dist
    ? Object.entries(profile.features.quoteStyle.dist).sort((a, b) => b[1] - a[1])[0]?.[0]
    : "";
  if (topStyle && topStyle !== expectedStyle && topStyle !== profileTop && depthZero.length >= 3 && !locked(context, "R01")) {
    const first = depthZero.find((span) => span.style === topStyle);
    if (first && !inProtected(protectedRanges, first.start, first.end)) {
      issues.push(makeIssue(context, {
        ruleId: "R01",
        layer: "register",
        severity: "info",
        confidence: "medium",
        start: first.start,
        end: first.end,
        actual: topStyle,
        suggestion: expectedStyle,
        explanation: `当前地域预设（${region.name}）默认用${region.quoteOpen}${region.quoteClose}；这篇整体用了另一套引号。若这是你的目标风格，可在指纹里锁定。`,
        sourceRef: region.source,
        fixability: "manual",
        evidence: { quote: snippetAround(text, first.start, first.end) },
      }));
    }
  }

  // R02: stacked exclamation/question marks beyond the register tolerance.
  const stackingMax = register.stackingMax;
  for (const match of text.matchAll(/[！!？?]{2,}/g)) {
    if (match[0].length <= stackingMax) continue;
    const start = match.index;
    const end = start + match[0].length;
    if (inProtected(protectedRanges, start, end)) continue;
    if (locked(context, "R02")) break;
    issues.push(makeIssue(context, {
      ruleId: "R02",
      layer: "register",
      severity: "info",
      confidence: "medium",
      start,
      end,
      actual: match[0],
      suggestion: match[0].slice(0, stackingMax),
      explanation: `${register.name}默认最多 ${stackingMax} 个感叹/问号；叠太多会让真正要强调的地方失焦。`,
      sourceRef: register.source,
      fixability: "manual",
      evidence: { quote: snippetAround(text, start, end) },
    }));
  }

  // R03: wave dash is a genre convention, not a universal mark.
  if (!register.allowWave && !locked(context, "R03")) {
    for (const match of text.matchAll(/[～~]/g)) {
      const start = match.index;
      const end = start + 1;
      if (inProtected(protectedRanges, start, end)) continue;
      issues.push(makeIssue(context, {
        ruleId: "R03",
        layer: "register",
        severity: "info",
        confidence: "low",
        start,
        end,
        actual: match[0],
        suggestion: "，",
        explanation: "出版/严肃预设不默认使用波浪号；网文/轻小说对话里可以保留。",
        sourceRef: register.source,
        fixability: "manual",
        evidence: { quote: snippetAround(text, start, end) },
      }));
      break;
    }
  }

  // R04: interpunct variants (foreign names, book-title separator).
  for (const match of text.matchAll(/[·・．]/g)) {
    if (match[0] === region.interpunct) continue;
    const start = match.index;
    const end = start + 1;
    if (inProtected(protectedRanges, start, end)) continue;
    if (/[0-9]/.test(text[start - 1] ?? "") || /[0-9]/.test(text[end] ?? "")) continue;
    if (locked(context, "R04")) break;
    const edit = makeEdit({ editId: "interpunct", start, end, expectedBefore: match[0], after: region.interpunct });
    issues.push(makeIssue(context, {
      ruleId: "R04",
      layer: "register",
      severity: "info",
      confidence: "medium",
      start,
      end,
      actual: match[0],
      suggestion: region.interpunct,
      explanation: `间隔号按${region.name}预设统一为「${region.interpunct}」。`,
      sourceRef: region.source,
      fixability: "manual",
      edits: [edit],
      evidence: { quote: snippetAround(text, start, end) },
    }));
  }

  // R05: dialogue tag preference is intentionally not a default rule in 0.1.
  // The profile reports the distribution; forcing "说：" or "说，" would be
  // a value judgement, so it stays a report-only feature.

  return issues;
}

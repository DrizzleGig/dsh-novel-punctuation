/**
 * Optional "model preference" reference pack. This is NOT an AI detector:
 * it only points at usage that research found more often in model text,
 * with explicit exceptions. Off by default.
 */
import { makeIssue, snippetAround, inProtected } from "./helpers.mjs";

export function patternRules(context) {
  const issues = [];
  const { text, settings, protectedRanges } = context;
  if (!settings.patternPack) return issues;

  // P01: dash used to suspend a conclusion right after a full stop.
  for (const match of text.matchAll(/[。！？][”」』]?[ \t]*——/g)) {
    const start = match.index + match[0].lastIndexOf("——");
    const end = start + 2;
    if (inProtected(protectedRanges, start, end)) continue;
    issues.push(makeIssue(context, {
      ruleId: "P01",
      layer: "pattern",
      severity: "info",
      confidence: "low",
      start,
      end,
      actual: "——",
      suggestion: "逗号/句号",
      explanation: "研究语料里，模型更常用破折号把结论悬置；真人作者常直接说结论。只是参考，不是判定。",
      sourceRef: "lieflat-less-ai-tone（约 520 万字研究）",
      fixability: "manual",
      evidence: { quote: snippetAround(text, start, end) },
    }));
    break;
  }

  // P02: semicolon chain of three or more clauses.
  for (const sentence of context.sentences) {
    const semicolons = [...sentence.text.matchAll(/；/g)];
    if (semicolons.length < 2) continue;
    const markStart = sentence.start + semicolons[0].index;
    if (inProtected(protectedRanges, markStart, markStart + 1)) continue;
    issues.push(makeIssue(context, {
      ruleId: "P02",
      layer: "pattern",
      severity: "info",
      confidence: "low",
      start: markStart,
      end: markStart + 1,
      actual: `一句 ${semicolons.length} 个分号`,
      suggestion: "拆成句号",
      explanation: "研究发现模型更爱用分号串起多个分句；真人作者更常直接断句。只是参考。",
      sourceRef: "lieflat-less-ai-tone（约 520 万字研究）",
      fixability: "manual",
      evidence: { quote: snippetAround(text, markStart, markStart + 1) },
    }));
    break;
  }

  // P03: conclusion-signposting colon.
  for (const match of text.matchAll(/(?:答案|原因|关键|核心|唯一|真相|目的|结果|办法|结论)[^。！？\n]{0,6}：/g)) {
    const start = match.index + match[0].length - 1;
    const end = start + 1;
    if (inProtected(protectedRanges, start, end)) continue;
    issues.push(makeIssue(context, {
      ruleId: "P03",
      layer: "pattern",
      severity: "info",
      confidence: "low",
      start,
      end,
      actual: "：",
      suggestion: "。或，",
      explanation: "“结论提示冒号”在研究里 AI 出现率约 2 倍；小说里可直接说结论。只是参考。",
      sourceRef: "lieflat-less-ai-tone（约 520 万字研究）",
      fixability: "manual",
      evidence: { quote: snippetAround(text, start, end) },
    }));
    break;
  }

  return issues;
}

/**
 * Write-before speaking brief. It is generated from aggregate statistics
 * only; it never includes corpus text and never exceeds 600 code points.
 */
import { LIMITS, STATS_VERSION } from "./schema.mjs";
import { featureValue, topDistKey } from "./analysis/profile.mjs";
import { getPresets } from "./rules/presets.mjs";
import { quoteLabel, tagLabel } from "./labels.mjs";

function line(value, max = 120) {
  const text = String(value ?? "").trim();
  return Array.from(text).length > max ? Array.from(text).slice(0, max).join("") : text;
}

export function buildBrief({ profile, settings, maxChars = LIMITS.maxBriefCodePoints }) {
  maxChars = Number.isFinite(maxChars) ? Math.max(0, Math.min(Math.floor(maxChars), LIMITS.maxBriefCodePoints)) : LIMITS.maxBriefCodePoints;
  const presets = getPresets(settings);
  const advice = [];
  const caveat = profile
    ? `这是从 ${profile.eligibleCodePoints} 字语料统计的倾向，不是硬规则；与你这次的新意图冲突时以你为准。`
    : "尚未建立作者指纹，下面只按地域/文体预设给默认值。";

  if (profile) {
    const quote = topDistKey(featureValue(profile, "quoteStyle"));
    const ellipsis = topDistKey(featureValue(profile, "ellipsisForm"));
    const dash = featureValue(profile, "dashPerK");
    const semi = featureValue(profile, "semicolonDialoguePerK");
    const stack = featureValue(profile, "stacking");
    const tag = featureValue(profile, "tagPosition");
    const sentence = featureValue(profile, "sentenceLengthMedian");
    if (quote) advice.push(featureValue(profile, "quoteStyle").confidence === "low"
      ? `引号样本较少，观察到 ${quoteLabel(quote)}。` : `引号主要用 ${quoteLabel(quote)}，同一段不要混用两套。`);
    if (ellipsis) advice.push(`省略号：主要用 ${ellipsis}；句尾省略号后不再加句号。`);
    if (dash) advice.push(`破折号约 ${dash.value} ${profile.statsVersion === STATS_VERSION ? "次" : "个符号（旧统计）"}/千字（p90 ${dash.p90 ?? dash.value}）。`);
    if (semi) advice.push(`对话里的分号：约 ${semi.value} 次/千字；能断句就断句。`);
    if (stack) {
      const total = stack.count;
      if (Number.isSafeInteger(total) && total > 0) advice.push(`叠用：档案里有 ${total} 处；一次最多两个。`);
      else if (Object.values(stack.dist ?? {}).some((value) => value > 0)) advice.push("叠用：档案中有叠用感叹号或问号的习惯。");
      else advice.push("叠用：档案里几乎不叠用感叹/问号；一次一个。");
    }
    if (tag) {
      const top = topDistKey(tag);
      if (top) advice.push(`提示语位置：以 ${tagLabel(top)} 为主；保持同一章的分布，不要每句都换。`);
    }
    if (sentence) advice.push(`句长：中位约 ${sentence.value} 字；不要为“参差”硬拆句。`);
    advice.push(`整体：${profile.quality === "strong" ? "样本充足" : profile.quality === "usable" ? "样本可用" : "样本偏少，建议只作参考"}。`);
  } else {
    advice.push(`引号：${presets.region.quoteOpen}${presets.region.quoteClose}；内层 ${presets.region.innerOpen}${presets.region.innerClose}。`);
    advice.push("省略号：……；句尾不再加句号；破折号：——。");
    advice.push(`叠用：${presets.register.name}默认最多 ${presets.register.stackingMax} 个感叹/问号。`);
    advice.push("对话提示语：前置用“：”，后置用“，”。");
    advice.push("段首/空行：按平台预览为准；本包只提示，不改排版。");
  }

  const header = profile
    ? `【标点简报·${line(profile.name, 40)}】${profile.quality === "strong" ? "样本充足" : profile.quality === "usable" ? "样本可用" : "样本偏少"}，${profile.eligibleCodePoints} 字。`
    : `【标点简报·预设】${presets.region.name} / ${presets.register.name}。`;
  const caveatLine = `【注意】${caveat}`;
  const selected = [];
  for (const item of advice) {
    const numbered = `${selected.length + 1}. ${item}`;
    const candidate = [header, ...selected, numbered, caveatLine].join("\n");
    if (Array.from(candidate).length > maxChars) break;
    selected.push(numbered);
  }
  let text = [header, ...selected, caveatLine].join("\n");
  const chars = Array.from(text);
  if (chars.length > maxChars) {
    text = maxChars ? chars.slice(0, maxChars - 1).join("") + "…" : "";
  }
  return { text, profileId: profile?.profileId ?? "", profileRevision: profile?.revision ?? 0,
    quality: profile?.quality ?? "none", advice, caveat, shownAdvice: selected.length,
    truncated: selected.length < advice.length || chars.length > maxChars || Array.from(profile?.name ?? "").length > 40 };
}

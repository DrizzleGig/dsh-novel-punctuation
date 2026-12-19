/**
 * Profile aggregation: chunk features -> median/MAD/percentiles,
 * quality, evidence. Pure except for the caller-provided text used
 * to cut evidence snippets.
 */
import { confidenceFor, makeFeatureStat, qualityFor, codePointSnippet, hashText, STATS_VERSION } from "../schema.mjs";
import { median, mad, percentile, round, safeDiv } from "../core/text.mjs";
import { quoteLabel } from "../labels.mjs";
import { computeFeatures } from "./features.mjs";

function sumDist(target, source) {
  for (const [key, value] of Object.entries(source ?? {})) {
    if (key === "_total") continue;
    target[key] = (target[key] ?? 0) + value;
  }
}

export function aggregateFeatures(entries) {
  const keys = new Set();
  for (const entry of entries) for (const key of Object.keys(entry.features ?? {})) keys.add(key);
  const totalEligible = entries.reduce((sum, entry) => sum + (entry.eligibleCodePoints ?? 0), 0);
  const features = {};

  for (const key of keys) {
    const samples = entries.map((entry) => entry.features?.[key]).filter(Boolean);
    if (!samples.length) continue;
    const kind = samples[0].kind;
    if (kind === "density") {
      const count = samples.reduce((sum, sample) => sum + (sample.count ?? 0), 0);
      const value = totalEligible ? (count / totalEligible) * 1000 : 0;
      const chunkValues = entries.map((entry) => {
        const sample = entry.features?.[key];
        if (!sample || !entry.eligibleCodePoints) return 0;
        return ((sample.count ?? 0) / entry.eligibleCodePoints) * 1000;
      });
      const center = median(chunkValues);
      features[key] = makeFeatureStat({
        kind: "density",
        value: round(value, 2),
        n: samples.length,
        count,
        median: round(center ?? 0, 2),
        mad: round(mad(chunkValues, center) ?? 0, 2),
        p10: round(percentile(chunkValues, 10) ?? 0, 2),
        p90: round(percentile(chunkValues, 90) ?? 0, 2),
        confidence: confidenceFor(totalEligible, count),
      });
    } else if (kind === "dist") {
      const dist = {};
      let count = 0;
      for (const sample of samples) {
        sumDist(dist, sample.dist);
        count += sample.count ?? 0;
      }
      features[key] = makeFeatureStat({
        kind: "dist",
        dist: Object.fromEntries(Object.entries(dist).sort((a, b) => b[1] - a[1])),
        n: samples.length,
        count,
        confidence: confidenceFor(totalEligible, count),
      });
    } else {
      const values = samples.map((sample) => sample.value).filter((value) => Number.isFinite(value));
      if (!values.length) continue;
      const center = median(values);
      features[key] = makeFeatureStat({
        kind: kind ?? "median",
        value: round(center ?? 0, 2),
        median: round(center ?? 0, 2),
        mad: round(mad(values, center) ?? 0, 2),
        p10: round(percentile(values, 10) ?? 0, 2),
        p90: round(percentile(values, 90) ?? 0, 2),
        n: samples.length,
        confidence: confidenceFor(totalEligible, samples.length),
      });
    }
  }

  return { features, eligibleCodePoints: totalEligible };
}

function findSnippet(text, start, end, maxCodePoints) {
  const from = Math.max(0, start - 20);
  const to = Math.min(text.length, end + 20);
  return codePointSnippet(text, from, to, maxCodePoints);
}

export function collectEvidence(text, features, options = {}) {
  const max = options.maxCodePoints ?? 80;
  const limit = options.limit ?? 12;
  const source = String(text ?? "");
  const evidence = [];
  const push = (feature, start, end, chapter = 0, paragraph = 0) => {
    if (evidence.length >= limit) return;
    if (start < 0 || end <= start) return;
    evidence.push({
      feature,
      chapter,
      paragraph,
      offset: start,
      quote: findSnippet(source, start, end, max),
      hash: hashText(source.slice(start, end)),
    });
  };

  const patterns = [
    ["ellipsisForm", /……|…|\.{3,}/g],
    ["dashForm", /——|—|--+/g],
    ["stacking", /[！!？?]{2,}/g],
    ["tagPunct", /[”」』][，,。]?[^。！？\n]{0,12}(?:说|问|道|喊|叫|答|笑|叹)/g],
    ["quoteStyle", /[“「『][^”」』\n]{0,40}[”」』]/g],
  ];
  for (const [feature, regex] of patterns) {
    let count = 0;
    for (const match of source.matchAll(regex)) {
      push(feature, match.index, match.index + match[0].length);
      count += 1;
      if (count >= 2) break;
    }
  }
  return evidence;
}

export function buildProfileData({ name, sourceRefs, chunks, evidence = [] }) {
  const aggregate = aggregateFeatures(chunks);
  const quality = qualityFor(aggregate.eligibleCodePoints, chunks.length);
  return {
    schemaVersion: 1,
    statsVersion: STATS_VERSION,
    profileId: "",
    name: name || "未命名指纹",
    revision: 1,
    sourceRefs,
    eligibleCodePoints: aggregate.eligibleCodePoints,
    quality,
    chunkCount: chunks.length,
    features: aggregate.features,
    evidence,
    overrides: { lockedRuleIds: [], mutedStyleRuleIds: [], preferredQuoteStyle: "" },
    createdAt: "",
    updatedAt: "",
  };
}

export function featureValue(profile, key, scope = "global") {
  return profile?.features?.[key]?.[scope] ?? profile?.features?.[key]?.["global"] ?? profile?.features?.[key] ?? null;
}

export function topDistKey(feature) {
  if (!feature?.dist) return "";
  return Object.entries(feature.dist).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
}

export function compareToProfile(profile, current) {
  const deviations = [];
  if (!profile || !current) return deviations;
  const quality = profile.quality;
  if (quality === "insufficient" || quality === "provisional") return deviations;

  const checkHigh = (key, label, direction = "high") => {
    const base = featureValue(profile, key);
    const now = current.features?.[key];
    if (!base || !now || typeof base.value !== "number" || typeof now.value !== "number") return;
    const p90 = base.p90 ?? base.value;
    const p10 = base.p10 ?? base.value;
    if (direction === "high" && now.value > Math.max(p90 * 1.4, base.value + 0.5)) {
      deviations.push({ key, label, direction: "high", current: now.value, profile: base.value, p90, p10, delta: round(now.value - base.value, 2) });
    }
    if (direction === "low" && now.value < Math.min(p10 * 0.6, base.value - 0.3)) {
      deviations.push({ key, label, direction: "low", current: now.value, profile: base.value, p90, p10, delta: round(now.value - base.value, 2) });
    }
  };

  checkHigh("dashPerK", "破折号密度", "high");
  checkHigh("semicolonPerK", "分号密度", "high");
  checkHigh("semicolonDialoguePerK", "对话里的分号", "high");
  checkHigh("exclaimPerK", "感叹号密度", "high");
  checkHigh("ellipsisPerK", "省略号密度", "high");

  const quoteBase = featureValue(profile, "quoteStyle");
  const quoteNow = current.features?.quoteStyle;
  if (quoteBase?.dist && quoteNow?.dist) {
    const preferred = topDistKey(quoteBase);
    const actual = topDistKey(quoteNow);
    if (preferred && actual && preferred !== actual) {
      deviations.push({ key: "quoteStyle", label: "引号样式", direction: "different", current: actual, profile: preferred });
    }
  }

  const ellipsisBase = featureValue(profile, "ellipsisForm");
  const ellipsisNow = current.features?.ellipsisForm;
  if (ellipsisBase?.dist && ellipsisNow?.dist) {
    const preferred = topDistKey(ellipsisBase);
    const actual = topDistKey(ellipsisNow);
    if (preferred && actual && preferred !== actual) {
      deviations.push({ key: "ellipsisForm", label: "省略号形态", direction: "different", current: actual, profile: preferred });
    }
  }

  return deviations;
}

export function profileSummary(profile) {
  if (!profile) return null;
  const pick = (key) => featureValue(profile, key);
  return {
    profileId: profile.profileId,
    name: profile.name,
    revision: profile.revision,
    statsVersion: profile.statsVersion ?? 1,
    quality: profile.quality,
    eligibleCodePoints: profile.eligibleCodePoints,
    chunkCount: profile.chunkCount,
    quoteStyle: quoteLabel(topDistKey(pick("quoteStyle"))),
    ellipsisForm: topDistKey(pick("ellipsisForm")),
    dashPerK: pick("dashPerK")?.value ?? 0,
    semicolonPerK: pick("semicolonPerK")?.value ?? 0,
    dialogueRatio: pick("dialogueCharRatio")?.value ?? 0,
    sentenceLengthMedian: pick("sentenceLengthMedian")?.value ?? 0,
    createdAt: profile.createdAt,
    updatedAt: profile.updatedAt,
  };
}

export function chunkFromText(text, chapterIndex = 0, protectedRanges) {
  const computed = computeFeatures(text, { protectedRanges });
  return { ...computed, chapterIndex };
}

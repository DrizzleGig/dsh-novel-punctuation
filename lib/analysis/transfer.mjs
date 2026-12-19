// Only statistics with a known shape cross the workspace boundary. Use the
// same projection for exports of profiles saved before validation existed.
import { isPunctuation } from "../core/tokenize.mjs";
import {
  isPlainObject, normalizeOverrides, qualityFor, confidenceFor,
  SCHEMA_VERSION, STATS_VERSION, QUALITY, CONFIDENCE,
} from "../schema.mjs";

const numeric = {
  density: new Set([
    "commaPerK", "periodPerK", "enumerationPerK", "semicolonPerK", "colonPerK", "questionPerK",
    "exclaimPerK", "ellipsisPerK", "dashPerK", "quoteOpenPerK", "parenPerK", "bookPerK",
    "halfwidthPerK", "semicolonDialoguePerK", "semicolonNarrationPerK",
  ]),
  ratio: new Set(["punctEntropy", "sentenceLengthCV", "oneLineParagraphRatio", "dialogueCharRatio", "dialogueTurnRatio"]),
  median: new Set(["sentenceLengthMedian", "commaClauseMedian", "commaClauseMad", "paragraphLengthMedian"]),
};
const categories = new Map([
  ["quoteStyle", (v) => ["curly", "curly-single", "corner", "corner-double", "ascii-double"].includes(v)],
  ["ellipsisForm", (v) => ["…", "……", "..."].includes(v)],
  ["dashForm", (v) => ["—", "——", "--"].includes(v)],
  ["stacking", (v) => /^[！!？?]{2,}$/.test(v)],
  ["colonType", (v) => ["提示语冒号", "其他冒号"].includes(v)],
  ["tagPosition", (v) => ["before", "middle", "after"].includes(v)],
  ["tagPunct", isPunctuation],
  ["insideQuoteFinal", (v) => v === "none" || isPunctuation(v)],
  ["markBigrams", (v) => v.length === 2 && isPunctuation(v[0]) && isPunctuation(v[1])],
]);

function invalid() {
  throw Object.assign(new Error("不是有效的指纹 JSON，请检查版本、样本数与统计字段。"), { code: "bad-profile" });
}

function count(value) {
  if (!Number.isSafeInteger(value) || value < 0) invalid();
  return value;
}

function number(value, max = Number.MAX_SAFE_INTEGER) {
  if (!Number.isFinite(value) || value < 0 || value > max) invalid();
  return value;
}

function feature(key, raw, eligible, chunks) {
  const category = categories.get(key);
  const kind = category ? "dist" : Object.keys(numeric).find((k) => numeric[k].has(key));
  if (!kind) return null;
  if (!isPlainObject(raw) || raw.kind !== kind) invalid();
  const stat = { kind, n: count(raw.n ?? chunks) };
  if (!stat.n || stat.n > chunks) invalid();
  if (raw.sourceCount !== undefined) {
    stat.sourceCount = count(raw.sourceCount);
    if (!stat.sourceCount || stat.sourceCount > chunks) invalid();
  }
  if (raw.count !== undefined) stat.count = count(raw.count);
  if (raw.confidence !== undefined && !CONFIDENCE.includes(raw.confidence)) invalid();
  stat.confidence = confidenceFor(eligible, kind === "density" || category ? stat.count ?? 0 : stat.n);
  if (category) {
    if (!isPlainObject(raw.dist)) invalid();
    stat.dist = {};
    for (const [label, share] of Object.entries(raw.dist)) {
      if (!category(label)) invalid();
      stat.dist[label] = number(share, Math.max(stat.count ?? 0, 1));
    }
    if (!stat.count && Object.values(stat.dist).some((v) => v > 0)) invalid();
  } else {
    const max = ["dialogueCharRatio", "oneLineParagraphRatio"].includes(key) ? 1 : Number.MAX_SAFE_INTEGER;
    stat.value = number(raw.value, max);
    for (const field of ["median", "mad", "p10", "p90"]) {
      if (raw[field] !== undefined) stat[field] = number(raw[field], max);
    }
    if (stat.p10 > stat.p90) invalid();
  }
  return stat;
}

export function portableProfile(input) {
  if (!isPlainObject(input)) invalid();
  const p = input.profile ?? input;
  if (!isPlainObject(p) || !isPlainObject(p.features)) invalid();
  for (const version of [input.schemaVersion, p.schemaVersion]) {
    if (version !== undefined && version !== SCHEMA_VERSION) invalid();
  }
  const statsVersion = p.statsVersion ?? 1;
  if (![1, STATS_VERSION].includes(statsVersion)) invalid();
  const eligibleCodePoints = count(p.eligibleCodePoints);
  const chunkCount = count(p.chunkCount);
  if (!eligibleCodePoints || !chunkCount || chunkCount > eligibleCodePoints) invalid();
  const features = {};
  for (const [key, value] of Object.entries(p.features)) {
    const stat = feature(key, value, eligibleCodePoints, chunkCount);
    if (stat) features[key] = stat;
  }
  if (!Object.values(features).some((stat) =>
    stat.kind !== "dist" || Object.values(stat.dist).some((value) => value > 0))) invalid();
  if (p.quality !== undefined && !QUALITY.includes(p.quality)) invalid();
  const ceiling = qualityFor(eligibleCodePoints, chunkCount);
  const quality = QUALITY[Math.min(QUALITY.indexOf(p.quality ?? ceiling), QUALITY.indexOf(ceiling))];
  return {
    schemaVersion: SCHEMA_VERSION, statsVersion, eligibleCodePoints, chunkCount, quality,
    name: typeof p.name === "string" ? p.name : "导入指纹",
    features, overrides: normalizeOverrides(p.overrides), evidence: [],
  };
}

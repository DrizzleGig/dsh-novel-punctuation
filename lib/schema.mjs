/**
 * Shared data contract for tools, panel RPC and disk.
 * Every shape that crosses a boundary is defined here once.
 */
import { createHash, randomUUID } from "node:crypto";

export const SCHEMA_VERSION = 1;
export const PACKAGE_VERSION = "0.3.0";
export const PARSER_VERSION = "0.2.4";
export const RULES_VERSION = "0.2.4";
export const STATS_VERSION = 2;
export const DIR_NAME = ".dsh-novel-punctuation";
export const PACKAGE_NAME = "dsh-novel-punctuation";

export const LIMITS = Object.freeze({
  maxFileBytes: 50 * 1024 * 1024,
  maxUnzippedBytes: 200 * 1024 * 1024,
  maxCompressionRatio: 100,
  maxEntries: 2000,
  maxTextCodePoints: 5_000_000,
  maxIssues: 200,
  maxCheckIssues: 50,
  maxEvidenceCodePoints: 80,
  maxBriefCodePoints: 600,
  maxCorpusEvidenceCodePoints: 5000,
  maxWorkEvidenceCodePoints: 8000,
});

export const REGIONS = Object.freeze(["mainland", "taiwan", "hongkong"]);
export const REGISTERS = Object.freeze(["publishing", "webnovel", "lightnovel"]);
export const STRICTNESS = Object.freeze(["conservative", "balanced", "strict"]);
export const CONFIDENCE = Object.freeze(["low", "medium", "high"]);
export const QUALITY = Object.freeze(["insufficient", "provisional", "usable", "strong"]);
export const LAYERS = Object.freeze(["hard", "register", "author", "pattern"]);
export const SEVERITY = Object.freeze(["error", "warning", "info"]);
export const FIXABILITY = Object.freeze(["auto", "manual", "none"]);

export function isStyleRule(id) {
  return typeof id === "string" && /^(?:R0[1-4]|A0[1-5]|P0[1-3])$/.test(id);
}

export function normalizeOverrides(raw) {
  const ids = (list) => Array.isArray(list) ? [...new Set(list.filter(isStyleRule))] : [];
  const quote = raw?.preferredQuoteStyle;
  return {
    lockedRuleIds: ids(raw?.lockedRuleIds),
    mutedStyleRuleIds: ids(raw?.mutedStyleRuleIds),
    preferredQuoteStyle: ["curly", "corner", "curly-single", "corner-double"].includes(quote) ? quote : "",
  };
}

export const DEFAULT_SETTINGS = Object.freeze({
  schemaVersion: SCHEMA_VERSION,
  region: "mainland",
  register: "webnovel",
  strictness: "balanced",
  autoApplySafeHardRules: false,
  keepEvidence: true,
  evidenceMaxCodePoints: LIMITS.maxEvidenceCodePoints,
  maxInputCodePoints: LIMITS.maxTextCodePoints,
  patternPack: false,
  activeProfileId: "",
  disabledRuleIds: [],
});

export function nowIso() {
  return new Date().toISOString();
}

export function makeId(prefix) {
  return `${prefix}_${randomUUID().replaceAll("-", "").slice(0, 16)}`;
}

export function hashText(text) {
  return `sha256:${createHash("sha256").update(String(text ?? ""), "utf8").digest("hex")}`;
}

export function codePointLength(text) {
  return Array.from(String(text ?? "")).length;
}

export function codePointSnippet(text, start, end, maxCodePoints = LIMITS.maxEvidenceCodePoints) {
  const source = String(text ?? "");
  const from = Math.max(0, Math.min(source.length, start));
  const to = Math.max(from, Math.min(source.length, end));
  let snippet = source.slice(from, to);
  if (codePointLength(snippet) > maxCodePoints) {
    snippet = Array.from(snippet).slice(0, maxCodePoints).join("");
  }
  return snippet;
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function normalizeSettings(input = {}) {
  const source = isPlainObject(input) ? input : {};
  const settings = { ...DEFAULT_SETTINGS };
  if (REGIONS.includes(source.region)) settings.region = source.region;
  if (REGISTERS.includes(source.register)) settings.register = source.register;
  if (STRICTNESS.includes(source.strictness)) settings.strictness = source.strictness;
  if (typeof source.autoApplySafeHardRules === "boolean") settings.autoApplySafeHardRules = source.autoApplySafeHardRules;
  if (typeof source.keepEvidence === "boolean") settings.keepEvidence = source.keepEvidence;
  if (Number.isFinite(source.evidenceMaxCodePoints)) {
    settings.evidenceMaxCodePoints = clamp(Math.floor(source.evidenceMaxCodePoints), 20, LIMITS.maxEvidenceCodePoints);
  }
  if (Number.isFinite(source.maxInputCodePoints)) {
    settings.maxInputCodePoints = clamp(Math.floor(source.maxInputCodePoints), 1000, LIMITS.maxTextCodePoints);
  }
  if (typeof source.patternPack === "boolean") settings.patternPack = source.patternPack;
  if (typeof source.activeProfileId === "string") settings.activeProfileId = source.activeProfileId;
  if (Array.isArray(source.disabledRuleIds)) {
    settings.disabledRuleIds = [...new Set(source.disabledRuleIds.filter((id) => typeof id === "string" && /^[A-Z]\d{2}$/.test(id)))];
  }
  return settings;
}

/**
 * A feature stat. Continuous values carry median/MAD/percentiles;
 * categorical values carry a distribution. `n` is the number of
 * independent chapter samples, not the raw occurrence count.
 */
export function makeFeatureStat({ kind, value, n = 0, median, mad, p10, p90, dist, count = 0, confidence = "low" } = {}) {
  const stat = { n, confidence };
  if (kind) stat.kind = kind;
  if (value !== undefined) stat.value = value;
  if (median !== undefined) stat.median = median;
  if (mad !== undefined) stat.mad = mad;
  if (p10 !== undefined) stat.p10 = p10;
  if (p90 !== undefined) stat.p90 = p90;
  if (dist !== undefined) stat.dist = dist;
  if (count) stat.count = count;
  return stat;
}

export function qualityFor(eligibleCodePoints, chapterCount = 0) {
  if (eligibleCodePoints >= 80_000 && chapterCount >= 5) return "strong";
  if (eligibleCodePoints >= 20_000) return "usable";
  if (eligibleCodePoints >= 5_000) return "provisional";
  return "insufficient";
}

export function confidenceFor(eligibleCodePoints, count = 0) {
  if (eligibleCodePoints >= 20_000 && count >= 3) return "high";
  if (eligibleCodePoints >= 5_000 && count >= 3) return "medium";
  return "low";
}

export function severityRank(severity) {
  return severity === "error" ? 0 : severity === "warning" ? 1 : 2;
}

export function compareIssues(a, b) {
  return (
    severityRank(a.severity) - severityRank(b.severity) ||
    (b.endUtf16 - b.startUtf16) - (a.endUtf16 - a.startUtf16) ||
    String(a.ruleId).localeCompare(String(b.ruleId)) ||
    a.startUtf16 - b.startUtf16
  );
}

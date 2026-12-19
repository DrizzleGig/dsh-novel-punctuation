/**
 * Deterministic punctuation features. One call describes one chunk
 * (a chapter or a whole check input); profile aggregation combines chunks.
 */
import { isAsciiPunctuation, isCjk, isPunctuation, scanMarks } from "../core/tokenize.mjs";
import { analyzeSegments, isInsideDialogue } from "./segments.mjs";
import { protectedRanges } from "../core/markdown.mjs";
import {
  eligibleCodePoints,
  mad,
  median,
  percentile,
  round,
  safeDiv,
  splitSentences,
} from "../core/text.mjs";

export function maskProtected(text, ranges) {
  if (!ranges.length) return text;
  const chars = String(text ?? "").split("");
  for (const range of ranges) {
    for (let i = range.start; i < range.end && i < chars.length; i += 1) {
      if (chars[i] !== "\n" && chars[i] !== "\r") chars[i] = " ";
    }
  }
  return chars.join("");
}

function density(value, count, n = 1) {
  return { kind: "density", value: round(value, 2), count, n };
}

function ratio(value, n = 1) {
  return { kind: "ratio", value: round(value, 4), n };
}

function medianStat(value, n = 1) {
  return { kind: "median", value: round(value, 2), n };
}

function distStat(dist, count = 0, n = 1) {
  return { kind: "dist", dist: sortDist(dist), count, n };
}

function sortDist(dist) {
  const entries = Object.entries(dist ?? {}).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return Object.fromEntries(entries);
}

function countBy(items) {
  const dist = {};
  for (const item of items) dist[item] = (dist[item] ?? 0) + 1;
  return dist;
}

function entropy(dist) {
  const values = Object.values(dist);
  const total = values.reduce((sum, value) => sum + value, 0);
  if (!total) return 0;
  let result = 0;
  for (const value of values) {
    const p = value / total;
    if (p > 0) result -= p * Math.log2(p);
  }
  return result;
}

function cv(values) {
  const list = values.filter((value) => Number.isFinite(value));
  if (list.length < 2) return 0;
  const mean = list.reduce((sum, value) => sum + value, 0) / list.length;
  if (!mean) return 0;
  const variance = list.reduce((sum, value) => sum + (value - mean) ** 2, 0) / list.length;
  return Math.sqrt(variance) / mean;
}

function classifyEllipsis(token) {
  if (token.startsWith("……")) return "……";
  if (/^\.+$/.test(token)) return "...";
  return "…";
}

function classifyDash(token) {
  if (token.startsWith("——")) return "——";
  if (/^-+$/.test(token)) return "--";
  return "—";
}

export function computeFeatures(text, options = {}) {
  const source = String(text ?? "");
  const ranges = options.protectedRanges ?? protectedRanges(source);
  const masked = maskProtected(source, ranges);
  const segments = options.segments ?? analyzeSegments(masked);
  const marks = scanMarks(masked);
  const chars = eligibleCodePoints(masked);
  const perK = (count) => safeDiv(count, chars) * 1000;

  const counts = {};
  for (const mark of marks) counts[mark.kind] = (counts[mark.kind] ?? 0) + 1;
  const charCounts = {};
  for (const mark of marks) charCounts[mark.char] = (charCounts[mark.char] ?? 0) + 1;

  const sentences = splitSentences(masked).filter((sentence) => eligibleCodePoints(sentence.text) > 0);
  const sentenceLengths = sentences.map((sentence) => eligibleCodePoints(sentence.text));
  const commaClauses = [];
  for (const sentence of sentences) {
    for (const part of sentence.text.split(/[，,]/)) {
      const length = eligibleCodePoints(part);
      if (length > 0) commaClauses.push(length);
    }
  }
  const paragraphLengths = segments.paragraphs.map((paragraph) => eligibleCodePoints(paragraph.text)).filter((value) => value > 0);
  const oneLineParagraphs = segments.paragraphs.filter((paragraph) => splitSentences(paragraph.text).length <= 1).length;

  const quoteOpenCount = counts.quoteOpen ?? 0;
  const dialogueTurns = Object.values(segments.quoteStyle).reduce((sum, value) => sum + value, 0);
  const ellipsisForms = classifyTokens(masked, /(?:…+|\.{3,})/g, classifyEllipsis);
  const dashForms = classifyTokens(masked, /—+|--+(?![-a-zA-Z_])/g, classifyDash);
  const stacking = classifyTokens(masked, /[！!？?]{2,}/g, (token) => token);
  const semicolonMarks = marks.filter((mark) => mark.kind === "semicolon");
  let semicolonDialogue = 0;
  for (const mark of semicolonMarks) if (isInsideDialogue(segments, mark.start, mark.end)) semicolonDialogue += 1;
  const semicolonNarration = semicolonMarks.length - semicolonDialogue;

  let dialogueIntroColons = 0;
  const colonMarks = marks.filter((mark) => mark.kind === "colon");
  for (const mark of colonMarks) {
    let next = mark.end;
    while (next < masked.length && /\s/.test(masked[next])) next += 1;
    if (/[“「『]/.test(masked[next] ?? "")) dialogueIntroColons += 1;
  }

  const halfwidth = marks.filter((mark) => isAsciiPunctuation(mark.char) && (isCjk(masked[mark.start - 1]) || isCjk(masked[mark.end]))).length;

  const bigrams = [];
  for (let i = 1; i < marks.length; i += 1) bigrams.push(`${marks[i - 1].char}${marks[i].char}`);
  const bigramDist = Object.fromEntries(Object.entries(countBy(bigrams)).sort((a, b) => b[1] - a[1]).slice(0, 10));

  const kindDist = {};
  for (const [kind, value] of Object.entries(counts)) kindDist[kind] = value;

  const features = {
    commaPerK: density(perK(counts.comma ?? 0), counts.comma ?? 0),
    periodPerK: density(perK(counts.sentence ?? 0), counts.sentence ?? 0),
    enumerationPerK: density(perK(counts.enumeration ?? 0), counts.enumeration ?? 0),
    semicolonPerK: density(perK(counts.semicolon ?? 0), counts.semicolon ?? 0),
    colonPerK: density(perK(counts.colon ?? 0), counts.colon ?? 0),
    questionPerK: density(perK(counts.question ?? 0), counts.question ?? 0),
    exclaimPerK: density(perK(counts.exclaim ?? 0), counts.exclaim ?? 0),
    ellipsisPerK: density(perK(ellipsisForms._total), ellipsisForms._total),
    dashPerK: density(perK(dashForms._total), dashForms._total),
    quoteOpenPerK: density(perK(quoteOpenCount), quoteOpenCount),
    parenPerK: density(perK(counts.parenOpen ?? 0), counts.parenOpen ?? 0),
    bookPerK: density(perK(counts.bookOpen ?? 0), counts.bookOpen ?? 0),
    halfwidthPerK: density(perK(halfwidth), halfwidth),
    punctEntropy: ratio(entropy(kindDist)),
    sentenceLengthMedian: medianStat(median(sentenceLengths) ?? 0, sentenceLengths.length),
    sentenceLengthCV: ratio(cv(sentenceLengths), sentenceLengths.length),
    commaClauseMedian: medianStat(median(commaClauses) ?? 0, commaClauses.length),
    commaClauseMad: medianStat(mad(commaClauses, median(commaClauses)) ?? 0, commaClauses.length),
    paragraphLengthMedian: medianStat(median(paragraphLengths) ?? 0, paragraphLengths.length),
    oneLineParagraphRatio: ratio(safeDiv(oneLineParagraphs, Math.max(1, segments.paragraphs.length)), segments.paragraphs.length),
    dialogueCharRatio: ratio(safeDiv(segments.dialogueChars, Math.max(1, segments.dialogueChars + segments.narrationChars))),
    dialogueTurnRatio: ratio(safeDiv(dialogueTurns, Math.max(1, segments.paragraphs.length)), dialogueTurns),
    quoteStyle: distStat(segments.quoteStyle, dialogueTurns),
    ellipsisForm: distStat(ellipsisForms, ellipsisForms._total ?? 0),
    dashForm: distStat(dashForms, dashForms._total ?? 0),
    stacking: distStat(stacking, stacking._total ?? 0),
    semicolonDialoguePerK: density(perK(semicolonDialogue), semicolonDialogue),
    semicolonNarrationPerK: density(perK(semicolonNarration), semicolonNarration),
    colonType: distStat({ "提示语冒号": dialogueIntroColons, "其他冒号": Math.max(0, colonMarks.length - dialogueIntroColons) }, colonMarks.length),
    tagPosition: distStat(segments.tagPosition, segments.tags.length),
    tagPunct: distStat(segments.tagPunct, segments.tags.length),
    insideQuoteFinal: distStat(segments.insideQuoteFinal, dialogueTurns),
    markBigrams: distStat(bigramDist, bigrams.length),
  };

  // Remove helper fields from distributions.
  for (const key of ["ellipsisForm", "dashForm", "stacking"]) {
    if (features[key]?.dist?._total !== undefined) delete features[key].dist._total;
  }

  return {
    features,
    masked,
    segments,
    counts,
    charCounts,
    eligibleCodePoints: chars,
    protectedRanges: ranges,
    sentenceCount: sentenceLengths.length,
    dialogueTurns,
  };
}

function classifyTokens(text, regex, classify) {
  const dist = {};
  let total = 0;
  for (const match of String(text ?? "").matchAll(regex)) {
    const key = classify(match[0]);
    dist[key] = (dist[key] ?? 0) + 1;
    total += 1;
  }
  dist._total = total;
  return dist;
}

export function summarizeFeature(feature) {
  if (!feature) return "";
  if (feature.kind === "dist") {
    const entries = Object.entries(feature.dist ?? {}).slice(0, 3);
    return entries.map(([key, value]) => `${key} ${value}`).join(" / ");
  }
  return String(feature.value ?? "");
}

export function percentileOf(feature, value) {
  if (!feature || feature.kind !== "median" || !feature.samples) return null;
  const below = feature.samples.filter((sample) => sample <= value).length;
  return safeDiv(below, feature.samples.length);
}

export { percentile };

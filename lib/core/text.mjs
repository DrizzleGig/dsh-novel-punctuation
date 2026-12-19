/**
 * Text segmentation helpers. Pure functions; no IO.
 */
import { isProtected, protectedRanges } from "./markdown.mjs";

export function normalizeNewlines(text) {
  return String(text ?? "").replace(/\r\n?/g, "\n");
}

export function splitParagraphs(text) {
  const source = String(text ?? "");
  const paragraphs = [];
  for (const match of source.matchAll(/[^\r\n]+/g)) {
    const line = match[0];
    const start = match.index;
    if (line.trim()) paragraphs.push({ text: line, start, end: start + line.length });
  }
  return paragraphs;
}

const SENTENCE_END = new Set(["。", "！", "？", "…", ".", "!", "?"]);
const CLOSERS = new Set(["”", "」", "』", "’", "）", ")", "】", "》", "〉"]);

export function splitSentences(text) {
  const source = String(text ?? "");
  const sentences = [];
  let start = 0;
  let index = 0;
  while (index < source.length) {
    const ch = source[index];
    if (ch === "." && /[0-9]/.test(source[index - 1] ?? "") && /[0-9]/.test(source[index + 1] ?? "")) {
      index += 1;
      continue;
    }
    if (SENTENCE_END.has(ch)) {
      let end = index + 1;
      // Ellipsis "……" and "……？" stay together.
      while (end < source.length && (source[end] === "…" || SENTENCE_END.has(source[end]))) end += 1;
      while (end < source.length && CLOSERS.has(source[end])) end += 1;
      const piece = source.slice(start, end);
      if (piece.trim()) sentences.push({ text: piece, start, end });
      start = end;
      index = end;
      continue;
    }
    if (ch === "\n" || ch === "\r") {
      const piece = source.slice(start, index);
      if (piece.trim()) sentences.push({ text: piece, start, end: index });
      start = index + 1;
    }
    index += 1;
  }
  const tail = source.slice(start);
  if (tail.trim()) sentences.push({ text: tail, start, end: source.length });
  return sentences;
}

// A decimal, a Markdown list item and a long line of prose are not titles.
// Keep compact numbered headings (e.g. 1.初见) for existing plain-text books.
const CHAPTER_RE = /^[ \t　]*(?:#{1,6}[ \t]+)?(第[零一二三四五六七八九十百千万两0-9]+[章节回卷篇部集]|Chapter[ \t]+[0-9]+|[0-9]+[、.．](?![ \t　0-9０-９]))[ \t　]*([^\r\n]*)$/gim;

export function chapterLabel(index) {
  return "第 " + (index + 1) + " 章";
}

export function splitChapters(text, ranges = protectedRanges(text)) {
  const source = String(text ?? "");
  const matches = [];
  for (const match of source.matchAll(CHAPTER_RE)) {
    const start = match.index;
    if (isProtected(ranges, start, start + match[0].length)) continue;
    const name = match[2].trim();
    const plausible = match[0].length <= 100 && Array.from(match[0]).length <= 48 && !/[，。！？；,!?;]/.test(name);
    if (!plausible && /^\d/.test(match[1])) continue;
    const title = plausible ? [match[1], name].filter(Boolean).join(" ") : "";
    matches.push({ start, title });
  }
  if (matches.length < 2) {
    return [{ index: 0, title: "全文", start: 0, end: source.length, text: source, ranges }];
  }
  if (source.slice(0, matches[0].start).trim()) {
    matches.unshift({ start: 0, title: "卷首" });
  } else {
    matches[0].start = 0;
  }
  // Reuse document-level ranges. Redetecting on a fragment can turn a closing
  // fence into a new opening fence or a thematic break into frontmatter.
  let cursor = 0;
  return matches.map(({ title, start }, index) => {
    const end = matches[index + 1]?.start ?? source.length;
    const local = [];
    while (cursor < ranges.length && ranges[cursor].start < end) {
      const range = ranges[cursor];
      local.push({ ...range, start: Math.max(range.start, start) - start, end: Math.min(range.end, end) - start });
      if (range.end > end) break;
      cursor++;
    }
    return { index, title: title || chapterLabel(index), start, end, text: source.slice(start, end), ranges: local };
  });
}

export function eligibleCodePoints(text) {
  let count = 0;
  for (const ch of String(text ?? "")) {
    if (/\s/.test(ch)) continue;
    if (/[\p{P}\p{S}]/u.test(ch)) continue;
    count += 1;
  }
  return count;
}

export function truncateCodePoints(text, limit) {
  const source = String(text ?? "");
  const chars = Array.from(source);
  if (chars.length <= limit) return source;
  return chars.slice(0, Math.max(0, limit)).join("");
}

export function median(values) {
  const list = values.filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
  if (!list.length) return undefined;
  const mid = Math.floor(list.length / 2);
  return list.length % 2 ? list[mid] : (list[mid - 1] + list[mid]) / 2;
}

export function mad(values, center = median(values)) {
  if (center === undefined) return undefined;
  return median(values.filter((value) => Number.isFinite(value)).map((value) => Math.abs(value - center)));
}

export function percentile(values, p) {
  const list = values.filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
  if (!list.length) return undefined;
  const index = Math.min(list.length - 1, Math.max(0, Math.round((p / 100) * (list.length - 1))));
  return list[index];
}

export function safeDiv(numerator, denominator) {
  return denominator ? numerator / denominator : 0;
}

export function round(value, digits = 2) {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

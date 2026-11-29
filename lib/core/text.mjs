/**
 * Text segmentation helpers. Pure functions; no IO.
 */

export function normalizeNewlines(text) {
  return String(text ?? "").replace(/\r\n?/g, "\n");
}

export function splitParagraphs(text) {
  const source = normalizeNewlines(text);
  const paragraphs = [];
  let offset = 0;
  for (const line of source.split("\n")) {
    const start = offset;
    const end = offset + line.length;
    if (line.trim()) paragraphs.push({ text: line, start, end });
    offset = end + 1;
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
    if (ch === "\n") {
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

const CHAPTER_RE = /^[ \t　]*(第[零一二三四五六七八九十百千万两0-9]+[章节回卷篇部集]|Chapter\s+[0-9]+|[0-9]+[、.．][ \t　]*)[ \t　]*(.*)$/gim;

export function splitChapters(text) {
  const source = normalizeNewlines(text);
  const matches = [];
  let match;
  CHAPTER_RE.lastIndex = 0;
  while ((match = CHAPTER_RE.exec(source))) {
    matches.push({
      start: match.index,
      title: (match[1] + (match[2] ? ` ${match[2]}` : "")).trim(),
    });
  }
  if (matches.length < 2) {
    return [{ index: 0, title: "全文", start: 0, end: source.length, text: source }];
  }
  // A title line at the very start belongs to the first chapter, not front matter.
  const chapters = [];
  for (let i = 0; i < matches.length; i += 1) {
    const start = i === 0 ? 0 : matches[i].start;
    const end = i + 1 < matches.length ? matches[i + 1].start : source.length;
    chapters.push({
      index: i,
      title: matches[i].title,
      start,
      end,
      text: source.slice(start, end),
    });
  }
  if (matches[0].start > 0) {
    chapters.unshift({ index: 0, title: "卷首", start: 0, end: matches[0].start, text: source.slice(0, matches[0].start) });
    chapters.forEach((chapter, index) => { chapter.index = index; });
  }
  return chapters;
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

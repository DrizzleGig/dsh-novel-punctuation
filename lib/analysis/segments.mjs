/**
 * Dialogue / narration segmentation. The output is the single source of
 * truth for every feature and rule that needs to know where dialogue is.
 *
 * Low-confidence paragraphs (unclosed quotes, crossing pairs, nested
 * ambiguity) are marked `uncertain`; rules must not emit local style
 * advice for them.
 */
import { findPairs, isCjk, isPunctuation, isQuoteChar, scanMarks } from "../core/tokenize.mjs";
import { splitParagraphs } from "../core/text.mjs";

const SPEECH_VERBS = [
  "说道", "说", "问道", "问", "答道", "答", "喊道", "喊", "叫道", "叫",
  "嘟囔", "嘀咕", "吼道", "吼", "骂道", "骂", "笑道", "笑", "叹道", "叹",
  "喃喃", "低语", "开口", "回答", "解释", "提醒", "警告", "嚷", "喝道",
  "沉声道", "轻声道", "冷声道", "低声道", "大声道", "小声道", "反问道", "追问道",
];
// A speech verb must not run into a noun that turns it into a normal verb
// ("他说道路很远" is not a dialogue tag; "答案" is not "答").
const SPEECH_RE = new RegExp(
  `(?:${SPEECH_VERBS.map((verb) => verb.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?![道路话事理明案容气头])`,
);

const DIALOGUE_STYLES = new Set(["curly", "corner", "curly-single", "corner-double"]);

function trimSpan(text, start, end) {
  let from = start;
  let to = end;
  while (from < to && /\s/.test(text[from])) from += 1;
  while (to > from && /\s/.test(text[to - 1])) to -= 1;
  return { start: from, end: to };
}

function lastMarkBefore(text, start, end) {
  let found = "";
  for (let i = start; i < end; i += 1) {
    if (isPunctuation(text[i])) found = text[i];
  }
  return found;
}

function firstMarkAfter(text, start, end) {
  for (let i = start; i < end; i += 1) {
    if (isPunctuation(text[i])) return text[i];
  }
  return "";
}

function sentenceTail(text, start) {
  let end = start;
  while (end < text.length && !/[。！？!?\n]/.test(text[end])) end += 1;
  if (end < text.length && /[。！？!?]/.test(text[end])) end += 1;
  return end;
}

function findTagAfter(text, closeEnd, paragraphEnd) {
  const limit = Math.min(paragraphEnd, closeEnd + 48);
  const end = Math.min(sentenceTail(text, closeEnd), limit);
  const raw = text.slice(closeEnd, end);
  const match = SPEECH_RE.exec(raw);
  if (!match) return null;
  // A tag must not contain another quote; otherwise it's a new dialogue turn.
  if (raw.includes("“") || raw.includes("「") || raw.includes("『")) return null;
  const trimmed = trimSpan(text, closeEnd, end);
  return {
    start: trimmed.start,
    end: trimmed.end,
    text: text.slice(trimmed.start, trimmed.end),
    position: "after",
    leadPunct: firstMarkAfter(text, closeEnd, trimmed.end),
    tailPunct: lastMarkBefore(text, trimmed.start, trimmed.end),
  };
}

function findTagBefore(text, openStart, paragraphStart) {
  const limit = Math.max(paragraphStart, openStart - 48);
  const rawStart = Math.max(limit, text.lastIndexOf("。", openStart - 1) + 1, text.lastIndexOf("！", openStart - 1) + 1, text.lastIndexOf("？", openStart - 1) + 1);
  const raw = text.slice(rawStart, openStart);
  const match = SPEECH_RE.exec(raw);
  if (!match) return null;
  if (raw.includes("”") || raw.includes("」") || raw.includes("』")) return null;
  const trimmed = trimSpan(text, rawStart, openStart);
  return {
    start: trimmed.start,
    end: trimmed.end,
    text: text.slice(trimmed.start, trimmed.end),
    position: "before",
    leadPunct: lastMarkBefore(text, trimmed.start, trimmed.end),
    tailPunct: lastMarkBefore(text, trimmed.start, trimmed.end),
  };
}

function findTagMiddle(text, closeEnd, nextOpenStart) {
  if (nextOpenStart <= closeEnd) return null;
  const raw = text.slice(closeEnd, nextOpenStart);
  const match = SPEECH_RE.exec(raw);
  if (!match) return null;
  const trimmed = trimSpan(text, closeEnd, nextOpenStart);
  return {
    start: trimmed.start,
    end: trimmed.end,
    text: text.slice(trimmed.start, trimmed.end),
    position: "middle",
    leadPunct: firstMarkAfter(text, closeEnd, trimmed.end),
    tailPunct: lastMarkBefore(text, trimmed.start, trimmed.end),
  };
}

export function analyzeSegments(text, options = {}) {
  const source = String(text ?? "");
  const paragraphs = splitParagraphs(source);
  const result = {
    paragraphs: [],
    dialogueChars: 0,
    narrationChars: 0,
    dialogueSpans: [],
    tags: [],
    quoteStyle: {},
    tagPosition: {},
    tagPunct: {},
    insideQuoteFinal: {},
    uncertain: false,
  };

  for (const paragraph of paragraphs) {
    const local = paragraph.text;
    const { pairs, unmatched } = findPairs(local);
    const quoteMarks = scanMarks(local).filter((mark) => isQuoteChar(mark.char));
    const dialoguePairs = pairs.filter((pair) => DIALOGUE_STYLES.has(pair.style) && pair.depth === 0);
    const hasUnclosedQuote = unmatched.some((item) => isQuoteChar(item.mark.char) || item.mark.char === '"');
    const startsWithOpen = /^[ \t　]*[“「『]/.test(local);
    const endsWithOpen = /[“「『][ \t　]*$/.test(local);
    const uncertain = hasUnclosedQuote || (quoteMarks.length > 0 && dialoguePairs.length === 0) || startsWithOpen && !/”|」|』/.test(local);
    const spans = [];
    const tags = [];

    for (let i = 0; i < dialoguePairs.length; i += 1) {
      const pair = dialoguePairs[i];
      const contentStart = pair.open.end;
      const contentEnd = pair.close.start;
      spans.push({
        start: paragraph.start + pair.open.start,
        end: paragraph.start + pair.close.end,
        contentStart: paragraph.start + contentStart,
        contentEnd: paragraph.start + contentEnd,
        style: pair.style,
        depth: pair.depth,
      });
      const next = dialoguePairs[i + 1];
      const after = findTagAfter(local, pair.close.end, local.length);
      const middle = next ? findTagMiddle(local, pair.close.end, next.open.start) : null;
      if (middle) {
        tags.push({ ...middle, start: paragraph.start + middle.start, end: paragraph.start + middle.end, pairIndex: i });
      } else if (after) {
        tags.push({ ...after, start: paragraph.start + after.start, end: paragraph.start + after.end, pairIndex: i });
      }
      if (i === 0) {
        const before = findTagBefore(local, pair.open.start, 0);
        if (before) tags.push({ ...before, start: paragraph.start + before.start, end: paragraph.start + before.end, pairIndex: i });
      }
    }

    const dialogueChars = spans.reduce((sum, span) => sum + Math.max(0, span.contentEnd - span.contentStart), 0);
    const totalChars = Math.max(1, paragraph.text.length);
    result.dialogueChars += dialogueChars;
    result.narrationChars += Math.max(0, totalChars - dialogueChars);
    for (const span of spans) {
      result.dialogueSpans.push(span);
      result.quoteStyle[span.style] = (result.quoteStyle[span.style] ?? 0) + 1;
      const last = source.slice(span.contentStart, span.contentEnd).trimEnd().at(-1);
      const finalMark = isPunctuation(last) ? last : "none";
      result.insideQuoteFinal[finalMark] = (result.insideQuoteFinal[finalMark] ?? 0) + 1;
    }
    for (const tag of tags) {
      result.tags.push(tag);
      result.tagPosition[tag.position] = (result.tagPosition[tag.position] ?? 0) + 1;
      const punct = tag.leadPunct || tag.tailPunct || "";
      if (punct) result.tagPunct[punct] = (result.tagPunct[punct] ?? 0) + 1;
    }
    if (uncertain) result.uncertain = true;

    const dialogueShare = dialogueChars / totalChars;
    result.paragraphs.push({
      start: paragraph.start,
      end: paragraph.end,
      text: paragraph.text,
      kind: uncertain ? "uncertain" : dialogueShare > 0.5 ? "dialogue" : dialogueShare > 0 ? "mixed" : "narration",
      confidence: uncertain ? "low" : "high",
      dialogueSpans: spans,
      tags,
    });
  }

  return result;
}

export function isInsideDialogue(segments, start, end) {
  return segments.dialogueSpans.some((span) => span.contentStart <= start && span.contentEnd >= end);
}

export function sentenceHasCjk(text) {
  for (const ch of String(text ?? "")) if (isCjk(ch)) return true;
  return false;
}

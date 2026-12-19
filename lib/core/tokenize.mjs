/**
 * Punctuation tokenizer. Pure functions only: no IO, no Cordis.
 *
 * All spans are UTF-16 [start, end) offsets so they can be applied to the
 * original JavaScript string. Statistics and evidence lengths are counted
 * in Unicode code points at the call site.
 */

const CJK_RANGES = [
  [0x3400, 0x4dbf],
  [0x4e00, 0x9fff],
  [0xf900, 0xfaff],
  [0x20000, 0x2fa1f],
];

const ASCII_PUNCT = new Set([",", ".", "?", "!", ":", ";", "(", ")", "[", "]", "{", "}", '"', "'", "-"]);
const CJK_PUNCT = new Set([
  "，", "。", "、", "；", "：", "？", "！", "…", "—", "～", "·", "．",
  "“", "”", "‘", "’", "「", "」", "『", "』",
  "（", "）", "《", "》", "〈", "〉", "【", "】", "〔", "〕", "［", "］", "｛", "｝",
  "＂", "＇", "－", "／", "＼", "｜", "＊", "＋", "＝", "＜", "＞", "＠", "＃", "＄", "％", "＆", "＿", "｀", "＾", "｜",
]);

// The set that stripPunctuation removes and that fixes may change. Math,
// currency and tag symbols are recognized by isPunctuation but NOT editable,
// so the "only punctuation changed" invariant stays meaningful.
const EDITABLE_PUNCT = new Set([
  "，", "。", "、", "；", "：", "？", "！", "…", "—", "～", "·", "．",
  "“", "”", "‘", "’", "「", "」", "『", "』",
  "（", "）", "《", "》", "〈", "〉", "【", "】", "〔", "〕", "［", "］", "｛", "｝",
  "－", "─", "・",
  ",", ".", "?", "!", ":", ";", "(", ")", "[", "]", "{", "}", '"', "'", "-",
]);

export const PAIR_OPEN = new Map([
  ["“", "”"], ["‘", "’"], ["「", "」"], ["『", "』"],
  ["（", "）"], ["(", ")"], ["[", "]"], ["【", "】"], ["《", "》"], ["〈", "〉"],
  ["{", "}"], ["〔", "〕"], ["［", "］"], ["｛", "｝"],
]);
export const PAIR_CLOSE = new Map([...PAIR_OPEN].map(([open, close]) => [close, open]));

const QUOTE_OPEN = new Set(["“", "‘", "「", "『"]);
const QUOTE_CLOSE = new Set(["”", "’", "」", "』"]);

const KIND_BY_CHAR = new Map();
for (const ch of ["。", "．", "."]) KIND_BY_CHAR.set(ch, "sentence");
for (const ch of ["，", ","]) KIND_BY_CHAR.set(ch, "comma");
KIND_BY_CHAR.set("、", "enumeration");
for (const ch of ["；", ";"]) KIND_BY_CHAR.set(ch, "semicolon");
for (const ch of ["：", ":"]) KIND_BY_CHAR.set(ch, "colon");
for (const ch of ["？", "?"]) KIND_BY_CHAR.set(ch, "question");
for (const ch of ["！", "!"]) KIND_BY_CHAR.set(ch, "exclaim");
KIND_BY_CHAR.set("…", "ellipsis");
KIND_BY_CHAR.set("—", "dash");
KIND_BY_CHAR.set("-", "hyphen");
for (const ch of ["～", "~"]) KIND_BY_CHAR.set(ch, "wave");
for (const ch of ["·", "・"]) KIND_BY_CHAR.set(ch, "interpunct");
for (const ch of QUOTE_OPEN) KIND_BY_CHAR.set(ch, "quoteOpen");
for (const ch of QUOTE_CLOSE) KIND_BY_CHAR.set(ch, "quoteClose");
for (const ch of ["（", "(", "[", "{", "【", "〔", "［", "｛"]) KIND_BY_CHAR.set(ch, "parenOpen");
for (const ch of ["）", ")", "]", "}", "】", "〕", "］", "｝"]) KIND_BY_CHAR.set(ch, "parenClose");
for (const ch of ["《", "〈"]) KIND_BY_CHAR.set(ch, "bookOpen");
for (const ch of ["》", "〉"]) KIND_BY_CHAR.set(ch, "bookClose");

export function isCjk(ch) {
  if (!ch) return false;
  const cp = ch.codePointAt(0);
  return CJK_RANGES.some(([from, to]) => cp >= from && cp <= to);
}

export function isAsciiLetterOrDigit(ch) {
  return !!ch && /[A-Za-z0-9]/.test(ch);
}

export function isAsciiPunctuation(ch) {
  return ASCII_PUNCT.has(ch);
}

export function isPunctuation(ch) {
  return CJK_PUNCT.has(ch) || ASCII_PUNCT.has(ch) || EDITABLE_PUNCT.has(ch);
}

export function isEditablePunctuation(ch) {
  return EDITABLE_PUNCT.has(ch);
}

export function markKind(ch) {
  return KIND_BY_CHAR.get(ch) ?? (isPunctuation(ch) ? "other" : "");
}

export function isQuoteChar(ch) {
  return QUOTE_OPEN.has(ch) || QUOTE_CLOSE.has(ch);
}

export function isFullWidthMark(ch) {
  if (!ch) return false;
  return ch.codePointAt(0) > 0xff00 && !ASCII_PUNCT.has(ch);
}

export function countCodePoints(text) {
  let count = 0;
  for (const _ of String(text ?? "")) count += 1;
  return count;
}

export function stripPunctuation(text) {
  const source = String(text ?? "");
  let out = "";
  for (const ch of source) if (!isEditablePunctuation(ch)) out += ch;
  return out;
}

export function splitsSurrogate(text, start, end) {
  const source = String(text ?? "");
  if (start > 0 && isLowSurrogate(source.charCodeAt(start)) && isHighSurrogate(source.charCodeAt(start - 1))) return true;
  if (end < source.length && isLowSurrogate(source.charCodeAt(end)) && isHighSurrogate(source.charCodeAt(end - 1))) return true;
  return false;
}

function isHighSurrogate(code) {
  return code >= 0xd800 && code <= 0xdbff;
}

function isLowSurrogate(code) {
  return code >= 0xdc00 && code <= 0xdfff;
}

/**
 * Scan punctuation marks. Runs of the same mark are kept as individual
 * marks; grouping is done by the rules and by form detection.
 */
export function scanMarks(text) {
  const source = String(text ?? "");
  const marks = [];
  let index = 0;
  for (const ch of source) {
    const start = index;
    const end = index + ch.length;
    if (isPunctuation(ch)) {
      marks.push({ char: ch, start, end, kind: markKind(ch), codePoint: ch.codePointAt(0) });
    }
    index = end;
  }
  return marks;
}

/**
 * Stack-based pairing for quotes and brackets. Ambiguous cases are left
 * unmatched instead of guessed: the caller must treat those as uncertain.
 */
export function findPairs(text, options = {}) {
  const source = String(text ?? "");
  const marks = options.marks ?? scanMarks(source);
  const stack = [];
  const pairs = [];
  const unmatched = [];
  let asciiDouble = null;

  for (const mark of marks) {
    const ch = mark.char;

    // Apostrophe inside an English word is not a Chinese single quote.
    if (ch === "’") {
      const prev = source[mark.start - 1] ?? "";
      const next = source[mark.end] ?? "";
      if (isAsciiLetterOrDigit(prev) && isAsciiLetterOrDigit(next)) continue;
    }

    if (ch === '"') {
      // Inches and seconds of arc must not open dialogue. A number can
      // still end a real quotation, as in "今天是 2024".
      if (/[0-9０-９]/.test(source[mark.start - 1] ?? "") &&
          (!asciiDouble || /[°′']\s*\d{1,3}(?:\.\d+)?$/.test(source.slice(Math.max(0, mark.start - 16), mark.start)))) continue;
      if (!asciiDouble) {
        asciiDouble = mark;
      } else {
        pairs.push({ open: asciiDouble, close: mark, style: "ascii-double", depth: 0 });
        asciiDouble = null;
      }
      continue;
    }

    if (PAIR_OPEN.has(ch)) {
      stack.push(mark);
      continue;
    }

    if (PAIR_CLOSE.has(ch)) {
      const wantedOpen = PAIR_CLOSE.get(ch);
      let foundAt = -1;
      for (let i = stack.length - 1; i >= 0; i -= 1) {
        if (stack[i].char === wantedOpen) {
          foundAt = i;
          break;
        }
      }
      if (foundAt < 0) {
        unmatched.push({ mark, reason: "close-without-open" });
        continue;
      }
      if (foundAt !== stack.length - 1) {
        // Crossing pairs: the inner opens are left unmatched.
        for (let i = stack.length - 1; i > foundAt; i -= 1) unmatched.push({ mark: stack[i], reason: "crossing" });
        stack.splice(foundAt + 1);
      }
      const open = stack.pop();
      pairs.push({ open, close: mark, style: pairStyle(open.char, ch), depth: 0 });
    }
  }

  for (const mark of stack) unmatched.push({ mark, reason: "open-without-close" });
  if (asciiDouble) unmatched.push({ mark: asciiDouble, reason: "open-without-close" });

  pairs.sort((a, b) => a.open.start - b.open.start);
  const active = [];
  for (const pair of pairs) {
    while (active.length && active[active.length - 1] <= pair.open.start) active.pop();
    pair.depth = active.length;
    active.push(pair.close.end);
  }

  return { pairs, unmatched };
}

export function pairStyle(open, close) {
  if (open === "“" && close === "”") return "curly";
  if (open === "‘" && close === "’") return "curly-single";
  if (open === "「" && close === "」") return "corner";
  if (open === "『" && close === "』") return "corner-double";
  if (open === "(" && close === ")") return "ascii-paren";
  if (open === "（" && close === "）") return "fullwidth-paren";
  if (open === "[" && close === "]") return "ascii-bracket";
  if (open === "【" && close === "】") return "lenticular";
  if (open === "《" && close === "》") return "book-angle";
  if (open === "〈" && close === "〉") return "book-inner";
  return "other";
}

export function isInsidePairs(pairs, start, end) {
  return pairs.some((pair) => pair.open.start < start && pair.close.end > end);
}

export function textAt(text, start, end) {
  return String(text ?? "").slice(start, end);
}

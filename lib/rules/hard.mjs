/**
 * Hard errors. These are structural or unambiguous form errors; they are
 * reported regardless of author preference. Only unambiguous fixes carry
 * `auto` edits.
 */
import { isAsciiPunctuation, isPunctuation, PAIR_CLOSE, PAIR_OPEN } from "../core/tokenize.mjs";
import { isAsciiPunctInCjkContext, makeEdit, makeIssue, snippetAround, inProtected } from "./helpers.mjs";

const ASCII_TO_FULL = new Map([
  [",", "，"], [".", "。"], ["?", "？"], ["!", "！"], [":", "："], [";", "；"],
]);

const FULL_TO_ASCII = new Map([...ASCII_TO_FULL].map(([ascii, full]) => [full, ascii]));

function cjkNear(text, start, end, radius = 12) {
  const from = Math.max(0, start - radius);
  const to = Math.min(text.length, end + radius);
  return /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/.test(text.slice(from, to));
}

export function hardRules(context) {
  const issues = [];
  const { text, protectedRanges, marks, unmatched, segments, pairs, region } = context;

  // H04: ASCII punctuation in a Chinese context (not numbers/URLs/English/code).
  for (const mark of marks) {
    if (!isAsciiPunctuation(mark.char) || mark.char === "-" || mark.char === "'") continue;
    if (!ASCII_TO_FULL.has(mark.char)) continue;
    if (inProtected(protectedRanges, mark.start, mark.end)) continue;
    if (mark.char === "." && (text[mark.start - 1] === "." || text[mark.end] === ".")) continue;
    if ((mark.char === "!" || mark.char === "?") && (text[mark.start - 1] === mark.char || text[mark.end] === mark.char)) continue;
    if (!isAsciiPunctInCjkContext(text, mark.start)) continue;
    const full = ASCII_TO_FULL.get(mark.char);
    const edit = makeEdit({
      editId: "h04",
      start: mark.start,
      end: mark.end,
      expectedBefore: mark.char,
      after: full,
    });
    issues.push(makeIssue(context, {
      ruleId: "H04",
      layer: "hard",
      severity: "error",
      confidence: "high",
      start: mark.start,
      end: mark.end,
      actual: mark.char,
      suggestion: full,
      explanation: "中文正文里混入了半角标点；数字、英文、URL 和代码里的半角保留。",
      sourceRef: "GB/T 15834-2011；中文排版惯例",
      fixability: "auto",
      edits: [edit],
      evidence: { quote: snippetAround(text, mark.start, mark.end) },
    }));
  }

  // H05: half-width parentheses around Chinese text. Use the pair stack so
  // nested "((中文))" converts every ASCII pair, not only the innermost one.
  for (const pair of pairs) {
    if (pair.style !== "ascii-paren") continue;
    const open = pair.open;
    const close = pair.close;
    const content = text.slice(open.end, close.start);
    if (!/[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/.test(content)) continue;
    if (inProtected(protectedRanges, open.start, close.end)) continue;
    const edits = [
      makeEdit({ editId: `open-${open.start}`, start: open.start, end: open.end, expectedBefore: "(", after: "（" }),
      makeEdit({ editId: `close-${close.start}`, start: close.start, end: close.end, expectedBefore: ")", after: "）" }),
    ];
    issues.push(makeIssue(context, {
      ruleId: "H05",
      layer: "hard",
      severity: "warning",
      confidence: "high",
      start: open.start,
      end: close.end,
      actual: "()",
      suggestion: "（）",
      explanation: "中文内容用了半角括号；数字、代码、URL 里的括号保留。",
      sourceRef: "GB/T 15834-2011",
      fixability: "auto",
      edits,
      evidence: { quote: snippetAround(text, open.start, close.end) },
    }));
  }

  // H06: ellipsis variants. `……` is the only accepted form in 0.1.
  // Scan whole runs so "………" or "。。。" becomes one edit, not a partial fix.
  for (const match of text.matchAll(/…+|\.{3,}|[。、]{3,}/g)) {
    const token = match[0];
    const start = match.index;
    const end = start + token.length;
    if (inProtected(protectedRanges, start, end)) continue;
    if (/^…+$/.test(token) && token.length === 2) continue;
    if (/^\.+$/.test(token) && !cjkNear(text, start, end)) continue;
    if (/^[。、]+$/.test(token) && token.length < 3) continue;
    const edit = makeEdit({ editId: "ellipsis", start, end, expectedBefore: token, after: "……" });
    issues.push(makeIssue(context, {
      ruleId: "H06",
      layer: "hard",
      severity: "error",
      confidence: "high",
      start,
      end,
      actual: token,
      suggestion: "……",
      explanation: "省略号统一用六点「……」，不用三点、句点堆或单个「…」。",
      sourceRef: "GB/T 15834-2011",
      fixability: "auto",
      edits: [edit],
      evidence: { quote: snippetAround(text, start, end) },
    }));
  }

  // H07: dash variants. `——` is the only accepted form; scan whole runs.
  for (const match of text.matchAll(/[—─－-]+/g)) {
    const token = match[0];
    const start = match.index;
    const end = start + token.length;
    if (inProtected(protectedRanges, start, end)) continue;
    if (token === "——") continue;
    const allHyphen = /^-+$/.test(token);
    const prev = text[start - 1] ?? "";
    const next = text[end] ?? "";
    if (token.length === 1 && token === "—" && /[0-9]/.test(prev) && /[0-9]/.test(next)) continue;
    if (allHyphen && token.length === 1 && !cjkNear(text, start, end)) continue;
    if (allHyphen && token.length === 1 && /[A-Za-z0-9]/.test(prev) && /[A-Za-z0-9]/.test(next)) continue;
    const edit = makeEdit({ editId: "dash", start, end, expectedBefore: token, after: "——" });
    issues.push(makeIssue(context, {
      ruleId: "H07",
      layer: "hard",
      severity: "error",
      confidence: "high",
      start,
      end,
      actual: token,
      suggestion: "——",
      explanation: "破折号统一用两个全角「——」；单线、双半角线、制表线都不是中文破折号。",
      sourceRef: "GB/T 15834-2011",
      fixability: "auto",
      edits: [edit],
      evidence: { quote: snippetAround(text, start, end) },
    }));
  }

  // H08: duplicate sentence/comma/semicolon/colon marks.
  for (const match of text.matchAll(/([。，；：])\1+/g)) {
    const token = match[0];
    if (token.startsWith("。") && token.length >= 3) continue; // H06
    const start = match.index;
    const end = start + token.length;
    if (inProtected(protectedRanges, start, end)) continue;
    const edit = makeEdit({ editId: "dedupe", start, end, expectedBefore: token, after: token[0] });
    issues.push(makeIssue(context, {
      ruleId: "H08",
      layer: "hard",
      severity: "warning",
      confidence: "high",
      start,
      end,
      actual: token,
      suggestion: token[0],
      explanation: "句末/逗号/分号/冒号连续重复；保留一个即可。",
      sourceRef: "GB/T 15834-2011",
      fixability: "auto",
      edits: [edit],
      evidence: { quote: snippetAround(text, start, end) },
    }));
  }

  // H09: ellipsis followed by one or more periods.
  for (const match of text.matchAll(/……[。.]+/g)) {
    const start = match.index;
    const end = start + match[0].length;
    if (inProtected(protectedRanges, start, end)) continue;
    const edit = makeEdit({ editId: "ellipsis-period", start, end, expectedBefore: match[0], after: "……" });
    issues.push(makeIssue(context, {
      ruleId: "H09",
      layer: "hard",
      severity: "warning",
      confidence: "high",
      start,
      end,
      actual: match[0],
      suggestion: "……",
      explanation: "句尾省略号后面通常不再加句号。",
      sourceRef: "GB/T 15834-2011",
      fixability: "auto",
      edits: [edit],
      evidence: { quote: snippetAround(text, start, end) },
    }));
  }

  // H10: punctuation at line start (avoid 避头尾). Report only.
  for (const match of text.matchAll(/(?:^|\n)([ \t　]*)([，。！？；：、）》」』])/g)) {
    const markStart = match.index + match[0].length - 1;
    const markEnd = markStart + 1;
    if (inProtected(protectedRanges, markStart, markEnd)) continue;
    issues.push(makeIssue(context, {
      ruleId: "H10",
      layer: "hard",
      severity: "info",
      confidence: "medium",
      start: markStart,
      end: markEnd,
      actual: match[2],
      suggestion: "移到上一行末尾",
      explanation: "标点出现在行首（避头尾）；是否移动由作者决定。",
      sourceRef: "中文排版惯例",
      fixability: "manual",
      evidence: { quote: snippetAround(text, markStart, markEnd) },
    }));
  }

  // H11: spaces before full-width punctuation. Report only: deleting a
  // space would violate the "only punctuation may change" invariant.
  for (const match of text.matchAll(/[ \t]+([，。！？；：、）》」』])/g)) {
    const start = match.index;
    const end = start + match[0].length;
    if (inProtected(protectedRanges, start, end)) continue;
    issues.push(makeIssue(context, {
      ruleId: "H11",
      layer: "hard",
      severity: "info",
      confidence: "medium",
      start,
      end,
      actual: match[0],
      suggestion: match[1],
      explanation: "全角标点前有空格；可能是有意的排版，先提示不自动改。",
      sourceRef: "中文排版惯例",
      fixability: "manual",
      evidence: { quote: snippetAround(text, start, end) },
    }));
  }

  // H12: space after a full-width mark. Same invariant: report only.
  for (const match of text.matchAll(/([，。！？；：、…])([ \t]+)/g)) {
    const start = match.index;
    const end = start + match[0].length;
    if (inProtected(protectedRanges, start, end)) continue;
    issues.push(makeIssue(context, {
      ruleId: "H12",
      layer: "hard",
      severity: "info",
      confidence: "medium",
      start,
      end,
      actual: match[0],
      suggestion: match[1],
      explanation: "全角标点后有空格；中文正文通常不留这个空格，先提示不自动改。",
      sourceRef: "中文排版惯例",
      fixability: "manual",
      evidence: { quote: snippetAround(text, start, end) },
    }));
  }

  // H16: dash immediately followed by ellipsis (or the reverse). This is a
  // style smell, not a hard error; report only.
  for (const match of text.matchAll(/——……|……——/g)) {
    const start = match.index;
    const end = start + match[0].length;
    if (inProtected(protectedRanges, start, end)) continue;
    issues.push(makeIssue(context, {
      ruleId: "H16",
      layer: "hard",
      severity: "info",
      confidence: "low",
      start,
      end,
      actual: match[0],
      suggestion: "二选一",
      explanation: "破折号与省略号连用会把“打断”和“未说完”混在一起；确认这里到底是哪一种。",
      sourceRef: "编辑惯例",
      fixability: "manual",
      evidence: { quote: snippetAround(text, start, end) },
    }));
  }

  // H01/H03: unmatched brackets or mismatched quotes. Quotation marks are
  // skipped here because unclosed cross-paragraph dialogue is a legitimate
  // novel pattern; segments mark those paragraphs uncertain instead.
  for (const item of unmatched) {
    const mark = item.mark;
    const isBracket = PAIR_OPEN.has(mark.char) || PAIR_CLOSE.has(mark.char);
    const isQuote = mark.char === "“" || mark.char === "”" || mark.char === "「" || mark.char === "」" || mark.char === "『" || mark.char === "』";
    if (isQuote && item.reason === "open-without-close") continue;
    if (!isBracket && !isQuote) continue;
    if (inProtected(protectedRanges, mark.start, mark.end)) continue;
    issues.push(makeIssue(context, {
      ruleId: isQuote ? "H03" : "H01",
      layer: "hard",
      severity: "error",
      confidence: "medium",
      start: mark.start,
      end: mark.end,
      actual: mark.char,
      suggestion: "",
      explanation: isQuote ? "引号闭合符与开启符不匹配，或引号未闭合。" : "括号/书名号不成对；补的位置可能不止一种，先不自动改。",
      sourceRef: "GB/T 15834-2011",
      fixability: "none",
      evidence: { quote: snippetAround(text, mark.start, mark.end) },
    }));
  }

  // H02: mixed quote systems in the same paragraph.
  for (const paragraph of segments.paragraphs) {
    const styles = new Set(paragraph.dialogueSpans.map((span) => span.style));
    if (styles.size < 2) continue;
    const second = paragraph.dialogueSpans.find((span) => span.style !== paragraph.dialogueSpans[0].style);
    if (!second) continue;
    issues.push(makeIssue(context, {
      ruleId: "H02",
      layer: "hard",
      severity: "warning",
      confidence: "high",
      start: second.start,
      end: second.end,
      actual: second.style,
      suggestion: "统一一种引号",
      explanation: "同一段对话混用了两套引号；地域/文体预设应取其一。",
      sourceRef: "地域预设",
      fixability: "manual",
      evidence: { quote: snippetAround(text, second.start, second.end) },
    }));
  }

  // H18: ASCII double quotes around Chinese text.
  for (const pair of pairs) {
    if (pair.style !== "ascii-double") continue;
    const content = text.slice(pair.open.end, pair.close.start);
    if (!/[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/.test(content)) continue;
    if (inProtected(protectedRanges, pair.open.start, pair.close.end)) continue;
    const edits = [
      makeEdit({ editId: "open", start: pair.open.start, end: pair.open.end, expectedBefore: pair.open.char, after: region.quoteOpen }),
      makeEdit({ editId: "close", start: pair.close.start, end: pair.close.end, expectedBefore: pair.close.char, after: region.quoteClose }),
    ];
    issues.push(makeIssue(context, {
      ruleId: "H18",
      layer: "hard",
      severity: "warning",
      confidence: "high",
      start: pair.open.start,
      end: pair.close.end,
      actual: `"${content}"`,
      suggestion: `${region.quoteOpen}${content}${region.quoteClose}`,
      explanation: "中文内容用了半角双引号；按当前地域预设统一。",
      sourceRef: "地域预设",
      fixability: "auto",
      edits,
      evidence: { quote: snippetAround(text, pair.open.start, pair.close.end) },
    }));
  }

  return issues;
}

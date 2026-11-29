import { test } from "node:test";
import assert from "node:assert/strict";
import { findPairs, markKind, scanMarks, stripPunctuation, splitsSurrogate } from "../lib/core/tokenize.mjs";
import { isProtected, protectedRanges } from "../lib/core/markdown.mjs";
import { eligibleCodePoints, splitChapters, splitParagraphs, splitSentences } from "../lib/core/text.mjs";

test("stripPunctuation removes marks but keeps words", () => {
  assert.equal(stripPunctuation("他说：“走……！”"), "他说走");
  assert.equal(stripPunctuation("A, B. 中文，标点。"), "A B 中文标点");
  assert.equal(stripPunctuation("a+b＋c"), "a+b＋c");
});

test("scanMarks reports UTF-16 spans", () => {
  const text = "😀。好";
  const marks = scanMarks(text);
  assert.equal(marks.length, 1);
  assert.equal(marks[0].char, "。");
  assert.equal(marks[0].start, 2);
  assert.equal(marks[0].end, 3);
  assert.equal(splitsSurrogate(text, 2, 3), false);
  assert.equal(splitsSurrogate(text, 1, 3), true);
});

test("findPairs handles nested quotes", () => {
  const text = "他说：“她喊‘走’。 ”";
  const { pairs, unmatched } = findPairs(text);
  assert.equal(unmatched.length, 0);
  assert.equal(pairs.length, 2);
  const outer = pairs.find((pair) => pair.open.char === "“");
  const inner = pairs.find((pair) => pair.open.char === "‘");
  assert.ok(outer && inner);
  assert.equal(inner.depth, 1);
});

test("findPairs leaves unmatched marks instead of guessing", () => {
  const text = "“没有闭合";
  const { pairs, unmatched } = findPairs(text);
  assert.equal(pairs.length, 0);
  assert.equal(unmatched.length, 1);
  assert.equal(unmatched[0].reason, "open-without-close");
});

test("markKind classifies common marks", () => {
  assert.equal(markKind("，"), "comma");
  assert.equal(markKind("……"[0]), "ellipsis");
  assert.equal(markKind("—"), "dash");
  assert.equal(markKind("「"), "quoteOpen");
  assert.equal(markKind("》"), "bookClose");
});

test("protectedRanges covers fences, inline code, links and urls", () => {
  const text = "正文，https://a.example/x?y=1\n```\n代码，\n```\n`行内，`\n[链](https://b.example)\n";
  const ranges = protectedRanges(text);
  assert.ok(isProtected(ranges, text.indexOf("https://a.example"), text.indexOf("https://a.example") + 10));
  assert.ok(isProtected(ranges, text.indexOf("代码，"), text.indexOf("代码，") + 3));
  assert.ok(isProtected(ranges, text.indexOf("行内，"), text.indexOf("行内，") + 3));
  assert.ok(isProtected(ranges, text.indexOf("https://b.example"), text.indexOf("https://b.example") + 8));
});

test("splitParagraphs and splitSentences keep offsets", () => {
  const text = "第一段。\n\n第二段！他说：“走。”";
  const paragraphs = splitParagraphs(text);
  assert.equal(paragraphs.length, 2);
  assert.equal(paragraphs[1].text, "第二段！他说：“走。”");
  const sentences = splitSentences(paragraphs[1].text);
  assert.equal(sentences.length, 2);
  assert.equal(sentences[0].text, "第二段！");
  assert.equal(sentences[1].text, "他说：“走。”");
});

test("splitSentences does not split a decimal number", () => {
  const sentences = splitSentences("价格是 3.14 元。下一句。");
  assert.equal(sentences.length, 2);
  assert.equal(sentences[0].text, "价格是 3.14 元。");
});

test("splitChapters finds Chinese chapter headings", () => {
  const text = "第一章 开始\n正文。\n第二章 继续\n正文二。\n第三章 结束\n正文三。";
  const chapters = splitChapters(text);
  assert.equal(chapters.length, 3);
  assert.equal(chapters[0].title, "第一章 开始");
  assert.equal(chapters[1].title, "第二章 继续");
  assert.ok(chapters[0].text.includes("正文。"));
});

test("eligibleCodePoints ignores punctuation and whitespace", () => {
  assert.equal(eligibleCodePoints("他说：“走。”"), 3);
  assert.equal(eligibleCodePoints("A B，C"), 3);
});

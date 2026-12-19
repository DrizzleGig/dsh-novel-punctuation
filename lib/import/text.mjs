import { cleanText, decodeBuffer } from "./detect.mjs";
import { markdownBlocks } from "../core/markdown.mjs";

export function parseTxt(buffer, preserveOffsets = false) {
  const { text, encoding } = decodeBuffer(buffer);
  return { text: preserveOffsets ? text : cleanText(text), format: "txt", warnings: encoding.includes("lossy") ? ["编码无法确定，已按 UTF-8 容错解码。"] : [] };
}

export function parseMd(buffer) {
  const { text, encoding } = decodeBuffer(buffer);
  const source = cleanText(text);
  const parts = [];
  let cursor = 0;
  for (const block of markdownBlocks(source)) {
    if (block.kind !== "frontmatter" && block.kind !== "comment") continue;
    parts.push(source.slice(cursor, block.start));
    cursor = block.end;
  }
  const value = parts.join("") + source.slice(cursor);
  return { text: value, format: "md", warnings: encoding.includes("lossy") ? ["编码无法确定，已按 UTF-8 容错解码。"] : [] };
}

import { cleanText, decodeBuffer } from "./detect.mjs";

export function parseTxt(buffer) {
  const { text, encoding } = decodeBuffer(buffer);
  return { text: cleanText(text), format: "txt", warnings: encoding.includes("lossy") ? ["编码无法确定，已按 UTF-8 容错解码。"] : [] };
}

export function parseMd(buffer) {
  const { text, encoding } = decodeBuffer(buffer);
  let value = cleanText(text);
  // Drop YAML frontmatter; it is metadata, not prose.
  value = value.replace(/^---\n[\s\S]*?\n---\n?/, "");
  value = value.replace(/<!--[\s\S]*?-->/g, "");
  return { text: value, format: "md", warnings: encoding.includes("lossy") ? ["编码无法确定，已按 UTF-8 容错解码。"] : [] };
}

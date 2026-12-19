import {
  assertNoDoctype,
  decodeXmlEntities,
  findZipEntry,
  ImportError,
  readZipText,
  safeUnzip,
} from "./limits.mjs";

export function parseDocx(buffer) {
  const { entries, stats } = safeUnzip(buffer);
  const documentPath = findZipEntry(entries, "word/document.xml");
  if (!documentPath) throw new ImportError("docx-no-document", "DOCX 缺少 word/document.xml。");
  let xml = readZipText(entries, documentPath);
  assertNoDoctype(xml, "DOCX");
  // Whitespace between XML runs is markup, not a paragraph or a space.
  // Text in field instructions and deleted runs is deliberately not read.
  xml = xml.replace(/<!--[\s\S]*?-->/g, "").replace(/<w:del\b[^>]*>[\s\S]*?<\/w:del>/g, "");
  const body = /<w:body\b[^>]*>([\s\S]*?)<\/w:body>/.exec(xml)?.[1] ?? xml;
  const parts = [];
  const fields = /<w:t\b[^>]*>([^<]*)<\/w:t\s*>|<w:(tab|br|cr)\b[^>]*>|<\/w:p\s*>|<w:p\b[^>]*\/>/g;
  for (const match of body.matchAll(fields)) {
    if (match[1] !== undefined) parts.push(decodeXmlEntities(match[1]));
    else parts.push(match[2] === "tab" ? "\t" : "\n");
  }
  const text = parts.join("").replace(/\n{3,}/g, "\n\n").trim();
  if (!text) throw new ImportError("docx-empty", "DOCX 没有可提取的正文。");
  return {
    text,
    format: "docx",
    warnings: stats.length > 1 ? [] : ["DOCX 结构较简单，脚注/批注可能未纳入。"],
  };
}
